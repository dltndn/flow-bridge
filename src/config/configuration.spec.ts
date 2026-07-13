import { validateConfiguration } from './configuration';

const requiredEnvironment = {
  GITEA_WEBHOOK_SECRET: 'webhook-secret',
  FLOW_API_KEY: 'flow-api-key',
  FLOW_DEFAULT_PROJECT_ID: 'default-project',
};

describe('validateConfiguration', () => {
  it.each([
    'GITEA_WEBHOOK_SECRET',
    'FLOW_API_KEY',
    'FLOW_DEFAULT_PROJECT_ID',
  ])('rejects a missing %s', (name) => {
    const environment: Record<string, string> = {
      ...requiredEnvironment,
    };
    delete environment[name];

    expect(() => validateConfiguration(environment)).toThrow(
      `${name} is required`,
    );
  });

  it.each([
    'GITEA_WEBHOOK_SECRET',
    'FLOW_API_KEY',
    'FLOW_DEFAULT_PROJECT_ID',
  ])('rejects an empty %s', (name) => {
    expect(() =>
      validateConfiguration({
        ...requiredEnvironment,
        [name]: ' ',
      }),
    ).toThrow(`${name} is required`);
  });

  it('rejects malformed FLOW_PROJECT_MAP JSON', () => {
    expect(() =>
      validateConfiguration({
        ...requiredEnvironment,
        FLOW_PROJECT_MAP: '{not-json}',
      }),
    ).toThrow('FLOW_PROJECT_MAP must be valid JSON');
  });

  it.each([
    ['an array', '["project"]'],
    ['a null value', 'null'],
    ['a non-string project ID', '{"team/backend":1234}'],
  ])('rejects FLOW_PROJECT_MAP containing %s', (_description, value) => {
    expect(() =>
      validateConfiguration({
        ...requiredEnvironment,
        FLOW_PROJECT_MAP: value,
      }),
    ).toThrow(
      'FLOW_PROJECT_MAP must be a JSON object with string project IDs',
    );
  });

  it('rejects a port outside the usable range', () => {
    expect(() =>
      validateConfiguration({
        ...requiredEnvironment,
        PORT: '65536',
      }),
    ).toThrow('PORT must be an integer between 1 and 65535');
  });

  it('applies documented defaults', () => {
    expect(validateConfiguration(requiredEnvironment)).toEqual({
      port: 3000,
      giteaWebhookSecret: 'webhook-secret',
      flowApiKey: 'flow-api-key',
      flowBaseUrl: 'https://api.flow.team',
      flowDefaultProjectId: 'default-project',
      flowProjectMap: {},
      dataDir: './data',
      dbPath: './data/flow-bridge.db',
    });
  });

  it('parses a valid FLOW_PROJECT_MAP', () => {
    expect(
      validateConfiguration({
        ...requiredEnvironment,
        FLOW_PROJECT_MAP: '{"team/backend":"1234"}',
      }).flowProjectMap,
    ).toEqual({ 'team/backend': '1234' });
  });

  it('keeps DATA_DIR and DB_PATH as separate values', () => {
    const configuration = validateConfiguration({
      ...requiredEnvironment,
      DATA_DIR: '/srv/flow-bridge/data',
      DB_PATH: '/app/data/flow-bridge.db',
    });

    expect(configuration.dataDir).toBe('/srv/flow-bridge/data');
    expect(configuration.dbPath).toBe('/app/data/flow-bridge.db');
  });
});
