import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { BridgeModule } from './bridge.module';
import { ThreadStore } from './thread-store';

describe('ThreadStore', () => {
  const stores: ThreadStore[] = [];
  const temporaryDirectories: string[] = [];

  afterEach(() => {
    for (const store of stores.splice(0)) {
      store.onApplicationShutdown();
    }

    for (const directory of temporaryDirectories.splice(0)) {
      rmSync(directory, { force: true, recursive: true });
    }
  });

  function createStore(
    databasePath = ':memory:',
    now: () => Date = () => new Date('2026-07-13T12:00:00.000Z'),
  ): ThreadStore {
    const store = new ThreadStore(databasePath, now);
    stores.push(store);
    return store;
  }

  function createTemporaryDatabasePath(): string {
    const directory = mkdtempSync(join(tmpdir(), 'flow-bridge-store-'));
    temporaryDirectories.push(directory);
    return join(directory, 'nested', 'flow-bridge.db');
  }

  it('creates the documented tables, columns, defaults, and primary keys', () => {
    const databasePath = createTemporaryDatabasePath();
    createStore(databasePath);

    const database = new Database(databasePath, { readonly: true });
    type TableColumn = {
      cid: number;
      name: string;
      type: string;
      notnull: number;
      dflt_value: string | null;
      pk: number;
    };
    const withoutColumnIds = (columns: TableColumn[]) =>
      columns.map(({ cid: _cid, ...column }) => column);
    const threads = withoutColumnIds(
      database.pragma('table_info(threads)') as TableColumn[],
    );
    const deliveries = withoutColumnIds(
      database.pragma('table_info(deliveries)') as TableColumn[],
    );
    database.close();

    expect(threads).toEqual([
      {
        name: 'thread_key',
        type: 'TEXT',
        notnull: 0,
        dflt_value: null,
        pk: 1,
      },
      {
        name: 'post_id',
        type: 'TEXT',
        notnull: 1,
        dflt_value: null,
        pk: 0,
      },
      {
        name: 'project_id',
        type: 'TEXT',
        notnull: 1,
        dflt_value: null,
        pk: 0,
      },
      {
        name: 'created_at',
        type: 'TEXT',
        notnull: 1,
        dflt_value: "datetime('now')",
        pk: 0,
      },
    ]);
    expect(deliveries).toEqual([
      {
        name: 'source',
        type: 'TEXT',
        notnull: 1,
        dflt_value: null,
        pk: 1,
      },
      {
        name: 'delivery_id',
        type: 'TEXT',
        notnull: 1,
        dflt_value: null,
        pk: 2,
      },
      {
        name: 'received_at',
        type: 'TEXT',
        notnull: 1,
        dflt_value: "datetime('now')",
        pk: 0,
      },
    ]);
  });

  it('finds inserted thread mappings and returns null for missing threads', () => {
    const store = createStore();

    expect(store.findThread('gitea:owner/repo:7')).toBeNull();

    store.insertThread({
      threadKey: 'gitea:owner/repo:7',
      postId: 'post-123',
      projectId: 'project-456',
    });

    expect(store.findThread('gitea:owner/repo:7')).toEqual({
      threadKey: 'gitea:owner/repo:7',
      postId: 'post-123',
      projectId: 'project-456',
    });
  });

  it('finds inserted completed deliveries by source and delivery ID', () => {
    const store = createStore();

    expect(store.hasDelivery('gitea', 'delivery-1')).toBe(false);

    store.insertDelivery('gitea', 'delivery-1');

    expect(store.hasDelivery('gitea', 'delivery-1')).toBe(true);
    expect(store.hasDelivery('gitea', 'delivery-2')).toBe(false);
    expect(store.hasDelivery('other', 'delivery-1')).toBe(false);
  });

  it('propagates primary-key errors for duplicate threads and deliveries', () => {
    const store = createStore();
    const thread = {
      threadKey: 'gitea:owner/repo:4',
      postId: 'post-1',
      projectId: 'project-1',
    };

    store.insertThread(thread);
    store.insertDelivery('gitea', 'delivery-1');

    expect(() => store.insertThread(thread)).toThrow(
      /UNIQUE constraint failed: threads\.thread_key/,
    );
    expect(() => store.insertDelivery('gitea', 'delivery-1')).toThrow(
      /UNIQUE constraint failed: deliveries\.source, deliveries\.delivery_id/,
    );
  });

  it('removes only deliveries older than 30 days and preserves all threads', () => {
    const databasePath = createTemporaryDatabasePath();
    const initialStore = createStore(databasePath);

    initialStore.insertThread({
      threadKey: 'old-thread',
      postId: 'post-old',
      projectId: 'project-old',
    });
    initialStore.insertDelivery('gitea', 'old');
    initialStore.insertDelivery('gitea', 'boundary');
    initialStore.insertDelivery('gitea', 'recent');
    initialStore.onApplicationShutdown();
    stores.splice(stores.indexOf(initialStore), 1);

    const database = new Database(databasePath);
    const setReceivedAt = database.prepare(
      'UPDATE deliveries SET received_at = ? WHERE delivery_id = ?',
    );
    setReceivedAt.run('2026-06-13 11:59:59', 'old');
    setReceivedAt.run('2026-06-13 12:00:00', 'boundary');
    setReceivedAt.run('2026-06-13 12:00:01', 'recent');
    database.close();

    const cleanedStore = createStore(
      databasePath,
      () => new Date('2026-07-13T12:00:00.000Z'),
    );

    expect(cleanedStore.hasDelivery('gitea', 'old')).toBe(false);
    expect(cleanedStore.hasDelivery('gitea', 'boundary')).toBe(true);
    expect(cleanedStore.hasDelivery('gitea', 'recent')).toBe(true);
    expect(cleanedStore.findThread('old-thread')).toEqual({
      threadKey: 'old-thread',
      postId: 'post-old',
      projectId: 'project-old',
    });
  });

  it('opens the database path supplied by validated configuration', async () => {
    const databasePath = createTemporaryDatabasePath();
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          isGlobal: true,
          load: [
            () => ({
              dbPath: databasePath,
              flowApiKey: 'test-flow-api-key',
              flowBaseUrl: 'https://flow.invalid',
              flowDefaultProjectId: 'default-project',
              flowProjectMap: {},
            }),
          ],
        }),
        BridgeModule,
      ],
    }).compile();
    await moduleRef.init();

    const store = moduleRef.get(ThreadStore);
    expect(store.findThread('missing')).toBeNull();

    await moduleRef.close();
    expect(() => store.findThread('missing')).toThrow(
      /The database connection is not open/,
    );
    const database = new Database(databasePath, { readonly: true });
    const tableNames = database
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
      )
      .all();
    database.close();

    expect(tableNames).toEqual([{ name: 'deliveries' }, { name: 'threads' }]);
  });
});
