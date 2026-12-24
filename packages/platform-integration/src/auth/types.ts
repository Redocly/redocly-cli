import type { ProjectRef } from '../resolve-project-ref.js';

export type PlatformCredentialsOptions = ProjectRef & {
  command: 'push' | 'push-status' | 'project publish' | 'project status';
};
