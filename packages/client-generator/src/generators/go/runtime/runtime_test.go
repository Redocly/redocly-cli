package client

import (
	"encoding/json"
	"io"
	"mime"
	"mime/multipart"
	"net/http"
	"net/url"
	"strings"
	"testing"
)

func TestIterPagesNumericCursor(t *testing.T) {
	pages := []string{
		`{"items":[1],"next_cursor":1000000}`,
		`{"items":[2],"next_cursor":123456789}`,
		`{"items":[3],"next_cursor":null}`,
	}

	var seenCursors []string
	callIndex := 0
	call := func(params url.Values) (any, *http.Response, error) {
		seenCursors = append(seenCursors, params.Get("cursor"))
		var decoded any
		if err := json.Unmarshal([]byte(pages[callIndex]), &decoded); err != nil {
			return nil, nil, err
		}
		callIndex++
		return decoded, &http.Response{StatusCode: http.StatusOK}, nil
	}

	spec := PaginationSpec{
		Style:      "cursor",
		Param:      "cursor",
		NextCursor: "/next_cursor",
	}

	pageCount := 0
	iterPages(call, spec, url.Values{})(func(_ any, err error) bool {
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		pageCount++
		return true
	})

	if pageCount != 3 {
		t.Fatalf("expected 3 pages, got %d", pageCount)
	}
	want := []string{"", "1000000", "123456789"}
	if len(seenCursors) != len(want) {
		t.Fatalf("expected cursors %v, got %v", want, seenCursors)
	}
	for i := range want {
		if seenCursors[i] != want[i] {
			t.Fatalf("request %d: expected cursor %q, got %q", i, want[i], seenCursors[i])
		}
	}
}

func TestIterPagesNumericCursorRepeatsInitialString(t *testing.T) {
	calls := 0
	call := func(params url.Values) (any, *http.Response, error) {
		calls++
		var decoded any
		if err := json.Unmarshal([]byte(`{"items":[1],"next_cursor":1000000}`), &decoded); err != nil {
			return nil, nil, err
		}
		return decoded, &http.Response{StatusCode: http.StatusOK}, nil
	}

	spec := PaginationSpec{
		Style:      "cursor",
		Param:      "cursor",
		NextCursor: "/next_cursor",
	}

	var gotErr error
	iterPages(call, spec, url.Values{"cursor": {"1000000"}})(func(_ any, err error) bool {
		if err != nil {
			gotErr = err
			return false
		}
		return true
	})

	if gotErr == nil || !strings.Contains(gotErr.Error(), "pagination did not advance") {
		t.Fatalf("expected pagination did not advance error, got %v", gotErr)
	}
	if calls != 1 {
		t.Fatalf("expected 1 call before detecting repeated cursor, got %d", calls)
	}
}

func TestToMultipartNumericField(t *testing.T) {
	body := map[string]any{
		"count":   1000000,
		"id":      123456789,
		"enabled": true,
		"name":    "item",
	}

	contentType, reader, err := toMultipart(body)
	if err != nil {
		t.Fatalf("toMultipart failed: %v", err)
	}

	_, params, err := mime.ParseMediaType(contentType)
	if err != nil {
		t.Fatalf("ParseMediaType failed: %v", err)
	}

	mr := multipart.NewReader(reader, params["boundary"])
	got := map[string]string{}
	for {
		part, err := mr.NextPart()
		if err == io.EOF {
			break
		}
		if err != nil {
			t.Fatalf("NextPart failed: %v", err)
		}
		data, err := io.ReadAll(part)
		if err != nil {
			t.Fatalf("ReadAll failed: %v", err)
		}
		got[part.FormName()] = string(data)
	}

	want := map[string]string{
		"count":   "1000000",
		"id":      "123456789",
		"enabled": "true",
		"name":    "item",
	}
	for k, w := range want {
		if got[k] != w {
			t.Errorf("field %q: expected %q, got %q", k, w, got[k])
		}
	}
}
