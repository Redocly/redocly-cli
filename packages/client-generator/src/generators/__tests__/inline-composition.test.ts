import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { outdent } from 'outdent';

import { generateClient } from '../../index.js';

describe('inline schema composition across generators (issue #3513)', () => {
  let workDir: string;

  beforeEach(async () => {
    workDir = await mkdtemp(join(tmpdir(), 'client-gen-inline-comp-'));
  });

  afterEach(async () => {
    await rm(workDir, { recursive: true, force: true });
  });

  it('emits named models in python, go, java, and php while keeping typescript and zod inline', async () => {
    const api = join(workDir, 'orders.yaml');
    await writeFile(
      api,
      outdent`
        openapi: 3.1.0
        info:
          title: Billing API
          version: 1.0.0
        paths:
          /orders:
            post:
              operationId: createOrder
              requestBody:
                required: true
                content:
                  application/json:
                    schema:
                      allOf:
                        - $ref: '#/components/schemas/Order'
                        - type: object
                          required: [idempotencyKey]
                          properties:
                            idempotencyKey:
                              type: string
              responses:
                '201':
                  description: Created order
                  content:
                    application/json:
                      schema:
                        allOf:
                          - $ref: '#/components/schemas/Order'
                          - type: object
                            required: [createdAt]
                            properties:
                              createdAt:
                                type: string
        components:
          schemas:
            Money:
              type: object
              required: [amount, currency]
              properties:
                amount:
                  type: number
                currency:
                  type: string
            Order:
              type: object
              required: [id, total, fee, lines]
              properties:
                id:
                  type: string
                total:
                  allOf:
                    - $ref: '#/components/schemas/Money'
                    - type: object
                      required: [tax]
                      properties:
                        tax:
                          type: number
                fee:
                  $ref: '#/components/schemas/Money'
                  type: object
                  required: [reason]
                  properties:
                    reason:
                      type: string
                lines:
                  type: array
                  items:
                    allOf:
                      - $ref: '#/components/schemas/Money'
                      - type: object
                        required: [sku]
                        properties:
                          sku:
                            type: string
                unflattenable:
                  allOf:
                    - $ref: '#/components/schemas/Money'
                    - oneOf:
                        - type: object
                          properties:
                            a:
                              type: string
                        - type: object
                          properties:
                            b:
                              type: integer
      `
    );

    const out = join(workDir, 'out', 'client.ts');
    const result = await generateClient({
      api,
      output: out,
      generators: ['typescript', 'zod', 'python', 'go', 'java', 'php'],
      codeSamples: true,
    });

    const byName = async (suffix: string) => {
      const match = result.files.find((f) => f.path.endsWith(suffix));
      expect(match, `missing generated file ending with ${suffix}`).toBeDefined();
      return readFile(match!.path, 'utf-8');
    };

    const ts = await byName('client.ts');
    expect(ts).toContain('total: Money & {');
    expect(ts).not.toContain('interface OrderTotal');

    const zod = await byName('client.zod.ts');
    expect(zod).toContain('MoneySchema as z.ZodType<any, any>).and(');
    expect(zod).not.toContain('OrderTotalSchema');

    const py = await byName('client.py');
    expect(py).toContain('class OrderTotal:');
    expect(py).toContain('class OrderFee:');
    expect(py).toContain('class OrderLinesItem:');
    expect(py).toContain('class CreateOrderRequest:');
    expect(py).toContain('class CreateOrderResponse:');
    expect(py).toContain('total: OrderTotal');
    expect(py).toContain('fee: OrderFee');
    expect(py).toContain('lines: List[OrderLinesItem]');
    expect(py).toContain('unflattenable: Optional[Any] = None');
    expect(py).toContain('body: CreateOrderRequest');
    expect(py).toContain('-> CreateOrderResponse:');

    const go = await byName('client.go');
    expect(go).toContain('type OrderTotal struct {');
    expect(go).toContain('type OrderFee struct {');
    expect(go).toContain('type OrderLinesItem struct {');
    expect(go).toContain('type CreateOrderRequest struct {');
    expect(go).toContain('type CreateOrderResponse struct {');
    expect(go).toMatch(/Total\s+OrderTotal\s+`json:"total"`/);
    expect(go).toMatch(/Fee\s+OrderFee\s+`json:"fee"`/);
    expect(go).toMatch(/Lines\s+\[\]OrderLinesItem\s+`json:"lines"`/);
    expect(go).toMatch(/Unflattenable\s+any\s+`json:"unflattenable,omitempty"`/);
    expect(go).toContain('CreateOrder(ctx context.Context, body CreateOrderRequest) (CreateOrderResponse, error)');

    const java = await byName('Client.java');
    expect(java).toContain('public record OrderTotal(');
    expect(java).toContain('public record OrderFee(');
    expect(java).toContain('public record OrderLinesItem(');
    expect(java).toContain('public record CreateOrderRequest(');
    expect(java).toContain('public record CreateOrderResponse(');
    expect(java).toContain('OrderTotal total');
    expect(java).toContain('OrderFee fee');
    expect(java).toContain('List<OrderLinesItem> lines');
    expect(java).toContain('Object unflattenable');
    expect(java).toContain('OrderTotal.fromJson(');
    expect(java).toContain('public CreateOrderResponse createOrder(CreateOrderRequest body)');

    const php = await byName('client.php');
    expect(php).toContain('class OrderTotal');
    expect(php).toContain('class OrderFee');
    expect(php).toContain('class OrderLinesItem');
    expect(php).toContain('class CreateOrderRequest');
    expect(php).toContain('class CreateOrderResponse');
    expect(php).toContain('public OrderTotal $total');
    expect(php).toContain('public OrderFee $fee');
    expect(php).toContain('public array $lines');
    expect(php).toContain('public mixed $unflattenable = null');
    expect(php).toContain('OrderTotal::fromArray(');
    expect(php).toContain(
      'public function createOrder(CreateOrderRequest $body, ?array $headers = null, ?string $idempotencyKey = null): CreateOrderResponse'
    );

    const samples = await byName('.code-samples.yaml');
    expect(samples).toContain('CreateOrderRequest{');
    expect(samples).toContain('CreateOrderResponse result = client.createOrder(body);');

    // Also verify Python pydantic mode works cleanly on the lifted models.
    const pyPydanticResult = await generateClient({
      api,
      output: join(workDir, 'pydantic', 'client.ts'),
      generators: ['python'],
      options: { python: { models: 'pydantic' } },
    });
    const pyPydantic = await readFile(pyPydanticResult.files[0].path, 'utf-8');
    expect(pyPydantic).toContain('class OrderTotal(BaseModel):');
    expect(pyPydantic).toContain('class CreateOrderRequest(BaseModel):');
    expect(pyPydantic).toContain('total: OrderTotal');
    expect(pyPydantic.indexOf('class OrderTotal(BaseModel):')).toBeLessThan(
      pyPydantic.indexOf('class Order(BaseModel):')
    );
    expect(pyPydantic.indexOf('class OrderLinesItem(BaseModel):')).toBeLessThan(
      pyPydantic.indexOf('class Order(BaseModel):')
    );
  });

  it('does not collide lifted model names with SDK runtime types like ApiError', async () => {
    const api = join(workDir, 'api-error.yaml');
    await writeFile(
      api,
      outdent`
        openapi: 3.1.0
        info:
          title: Errors API
          version: 1.0.0
        paths:
          /status:
            get:
              operationId: getStatus
              responses:
                '200':
                  description: OK
                  content:
                    application/json:
                      schema:
                        $ref: '#/components/schemas/Api'
        components:
          schemas:
            BaseError:
              type: object
              required: [code]
              properties:
                code:
                  type: string
            Api:
              type: object
              properties:
                error:
                  allOf:
                    - $ref: '#/components/schemas/BaseError'
                    - type: object
                      required: [detail]
                      properties:
                        detail:
                          type: string
            L:
              type: object
              properties:
                ist:
                  allOf:
                    - $ref: '#/components/schemas/BaseError'
                    - type: object
                      required: [detail]
                      properties:
                        detail:
                          type: string
            Config:
              type: object
              properties:
                model:
                  allOf:
                    - $ref: '#/components/schemas/BaseError'
                    - type: object
                      required: [detail]
                      properties:
                        detail:
                          type: string
            Orderfee:
              type: object
              properties:
                code:
                  type: string
            Order:
              type: object
              properties:
                fee:
                  allOf:
                    - $ref: '#/components/schemas/BaseError'
                    - type: object
                      required: [detail]
                      properties:
                        detail:
                          type: string
      `
    );

    const result = await generateClient({
      api,
      output: join(workDir, 'err-out', 'client.ts'),
      generators: ['python', 'go', 'java', 'php'],
    });
    const py = await readFile(
      result.files.find((f) => f.path.endsWith('client.py'))!.path,
      'utf-8'
    );
    expect(py).toContain('class ApiError2:');
    expect(py).toContain('error: Optional[ApiError2] = None');
    expect(py).toContain('class ApiError(Exception):');
    expect(py).toContain('class LIst2:');
    expect(py).toContain('ist: Optional[LIst2] = None');

    const java = await readFile(
      result.files.find((f) => f.path.endsWith('Client.java'))!.path,
      'utf-8'
    );
    expect(java).toContain('public record ConfigModel(');
    expect(java).toContain('public record ConfigModel2(');

    const php = await readFile(
      result.files.find((f) => f.path.endsWith('client.php'))!.path,
      'utf-8'
    );
    expect(php).toContain('class Orderfee');
    expect(php).toContain('class OrderFee2');
  });
});
