import type { FastifyInstance } from 'fastify';

/**
 * Database helper class that wraps PostgreSQL connections
 * Provides a centralized way to execute queries with proper error handling
 */
export class Database {
  constructor(private fastify: FastifyInstance) {}

  /**
   * Get a connection from the pool
   */
  async connect() {
    return this.fastify.pg.connect();
  }

  /**
   * Execute a query with automatic connection management
   * Connection is automatically released after the query
   */
  async query<T = any>(
    sql: string,
    params?: any[]
  ): Promise<{ rows: T[]; rowCount: number }> {
    const client = await this.connect();
    try {
      const result = await client.query(sql, params);
      return {
        rows: result.rows as T[],
        rowCount: result.rowCount || 0,
      };
    } finally {
      client.release();
    }
  }

  /**
   * Execute a query and return the first row
   */
  async queryOne<T = any>(sql: string, params?: any[]): Promise<T | null> {
    const result = await this.query<T>(sql, params);
    return result.rows[0] || null;
  }

  /**
   * Execute a query and return all rows
   */
  async queryAll<T = any>(sql: string, params?: any[]): Promise<T[]> {
    const result = await this.query<T>(sql, params);
    return result.rows;
  }
}

/**
 * Create a database instance for use in routes and services
 */
export function createDatabase(fastify: FastifyInstance): Database {
  return new Database(fastify);
}
