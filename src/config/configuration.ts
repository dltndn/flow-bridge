export interface AppConfiguration {
  port: number;
  giteaWebhookSecret: string;
  flowApiKey: string;
  flowBaseUrl: string;
  flowDefaultProjectId: string;
  flowProjectMap: Record<string, string>;
  dataDir: string;
  dbPath: string;
}

const defaults = {
  port: 3000,
  flowBaseUrl: 'https://api.flow.team',
  dataDir: './data',
  dbPath: './data/flow-bridge.db',
} as const;

function requiredString(
  environment: Record<string, unknown>,
  name: string,
): string {
  const value = environment[name];

  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${name} is required`);
  }

  return value;
}

function optionalString(
  environment: Record<string, unknown>,
  name: string,
  fallback: string,
): string {
  const value = environment[name];

  if (value === undefined) {
    return fallback;
  }

  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${name} must be a non-empty string`);
  }

  return value;
}

function parsePort(value: unknown): number {
  if (value === undefined) {
    return defaults.port;
  }

  const port = typeof value === 'string' ? Number(value) : Number.NaN;

  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }

  return port;
}

function parseProjectMap(value: unknown): Record<string, string> {
  if (value === undefined) {
    return {};
  }

  if (typeof value !== 'string') {
    throw new Error('FLOW_PROJECT_MAP must be valid JSON');
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error('FLOW_PROJECT_MAP must be valid JSON');
  }

  if (
    parsed === null ||
    Array.isArray(parsed) ||
    typeof parsed !== 'object' ||
    Object.values(parsed).some(
      (projectId) =>
        typeof projectId !== 'string' || projectId.trim().length === 0,
    )
  ) {
    throw new Error(
      'FLOW_PROJECT_MAP must be a JSON object with string project IDs',
    );
  }

  return parsed as Record<string, string>;
}

export function validateConfiguration(
  environment: Record<string, unknown>,
): AppConfiguration {
  return {
    port: parsePort(environment.PORT),
    giteaWebhookSecret: requiredString(
      environment,
      'GITEA_WEBHOOK_SECRET',
    ),
    flowApiKey: requiredString(environment, 'FLOW_API_KEY'),
    flowBaseUrl: optionalString(
      environment,
      'FLOW_BASE_URL',
      defaults.flowBaseUrl,
    ),
    flowDefaultProjectId: requiredString(
      environment,
      'FLOW_DEFAULT_PROJECT_ID',
    ),
    flowProjectMap: parseProjectMap(environment.FLOW_PROJECT_MAP),
    dataDir: optionalString(environment, 'DATA_DIR', defaults.dataDir),
    dbPath: optionalString(environment, 'DB_PATH', defaults.dbPath),
  };
}
