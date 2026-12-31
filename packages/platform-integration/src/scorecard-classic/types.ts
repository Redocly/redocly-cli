import type { ScorecardConfig } from '@redocly/config';
import type { NormalizedProblem, ResolvedConfig } from '@redocly/openapi-core';

export type ScorecardProblem = NormalizedProblem & { scorecardLevel?: string };

export type RemoteScorecardAndPlugins = {
  scorecard: ScorecardConfig;
  plugins: string | undefined;
  pluginsUrl: string | undefined;
};

export type Project = {
  id: `prj_${string}`;
  slug: string;
  // `null` when the project has no production build yet.
  config: (ResolvedConfig & { scorecardClassic?: ScorecardConfig }) | null;
  pluginsUrl: string | null;
};
