import { OnApplicationShutdown } from '@nestjs/common';
import Database, { Statement } from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export interface ThreadMapping {
  threadKey: string;
  postId: string;
  projectId: string;
}

const DELIVERY_RETENTION_MILLISECONDS = 30 * 24 * 60 * 60 * 1_000;

function toSqliteTimestamp(date: Date): string {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

export class ThreadStore implements OnApplicationShutdown {
  private readonly database: Database.Database;
  private readonly findThreadStatement: Statement<[string], ThreadMapping>;
  private readonly insertThreadStatement: Statement<
    [string, string, string]
  >;
  private readonly findDeliveryStatement: Statement<
    [string, string],
    { found: number }
  >;
  private readonly insertDeliveryStatement: Statement<[string, string]>;

  constructor(
    databasePath: string,
    now: () => Date = () => new Date(),
  ) {
    mkdirSync(dirname(databasePath), { recursive: true });
    this.database = new Database(databasePath);

    this.database.exec(`
      CREATE TABLE IF NOT EXISTS threads (
        thread_key TEXT PRIMARY KEY,
        post_id    TEXT NOT NULL,
        project_id TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS deliveries (
        source      TEXT NOT NULL,
        delivery_id TEXT NOT NULL,
        received_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (source, delivery_id)
      );
    `);

    const cutoff = new Date(now().getTime() - DELIVERY_RETENTION_MILLISECONDS);
    this.database
      .prepare('DELETE FROM deliveries WHERE received_at < ?')
      .run(toSqliteTimestamp(cutoff));

    this.findThreadStatement = this.database.prepare<
      [string],
      ThreadMapping
    >(`
      SELECT
        thread_key AS threadKey,
        post_id AS postId,
        project_id AS projectId
      FROM threads
      WHERE thread_key = ?
    `);
    this.insertThreadStatement = this.database.prepare<
      [string, string, string]
    >(`
      INSERT INTO threads (thread_key, post_id, project_id)
      VALUES (?, ?, ?)
    `);
    this.findDeliveryStatement = this.database.prepare<
      [string, string],
      { found: number }
    >(`
      SELECT 1 AS found
      FROM deliveries
      WHERE source = ? AND delivery_id = ?
    `);
    this.insertDeliveryStatement = this.database.prepare<[string, string]>(`
      INSERT INTO deliveries (source, delivery_id)
      VALUES (?, ?)
    `);
  }

  findThread(threadKey: string): ThreadMapping | null {
    return this.findThreadStatement.get(threadKey) ?? null;
  }

  insertThread(mapping: ThreadMapping): void {
    this.insertThreadStatement.run(
      mapping.threadKey,
      mapping.postId,
      mapping.projectId,
    );
  }

  hasDelivery(source: string, deliveryId: string): boolean {
    return this.findDeliveryStatement.get(source, deliveryId) !== undefined;
  }

  insertDelivery(source: string, deliveryId: string): void {
    this.insertDeliveryStatement.run(source, deliveryId);
  }

  onApplicationShutdown(): void {
    this.database.close();
  }
}
