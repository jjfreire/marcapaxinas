import type { Client, InStatement, Transaction, TransactionMode } from "@libsql/client";

// One writer at a time in this process. SQLite allows a single writer,
// and the local libSQL client runs each statement synchronously on a pool
// of connections: while one write transaction is open (across the awaits
// between its queries), a write from another connection fails at once
// with SQLITE_BUSY. A busy timeout can't fix that, because waiting blocks
// the event loop, so the open transaction never gets to commit. Instead,
// write transactions and writes outside one queue here, in turn. Reads
// don't queue: in WAL mode they never wait for the writer. The same code
// runs against Turso, where it only orders this instance's writes.
//
// Never write through `db` inside a `db.transaction()` callback (use the
// `tx`): it would wait for its own transaction. The wait gives up after
// LOCK_WAIT_MS with an error instead of hanging.
const LOCK_WAIT_MS = 15_000;

export function serialiseWrites(client: Client): Client {
  let tail: Promise<void> = Promise.resolve();

  // Waits for the writes queued before this one; returns the release.
  async function lock(): Promise<() => void> {
    let release!: () => void;
    const mine = new Promise<void>((resolve) => (release = resolve));
    const before = tail;
    tail = before.then(() => mine);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<"timeout">((resolve) => (timer = setTimeout(() => resolve("timeout"), LOCK_WAIT_MS)));
    const outcome = await Promise.race([before.then(() => "ready" as const), timedOut]);
    clearTimeout(timer);
    if (outcome === "timeout") {
      // Keep the queue intact: hand our turn on as soon as it comes.
      void before.then(release);
      throw new Error(`Waited over ${LOCK_WAIT_MS} ms for the database write lock (a write through db inside a transaction?)`);
    }
    let released = false;
    return () => {
      if (!released) {
        released = true;
        release();
      }
    };
  }

  async function locked<T>(run: () => Promise<T>): Promise<T> {
    const release = await lock();
    try {
      return await run();
    } finally {
      release();
    }
  }

  const isRead = (stmt: InStatement) => /^\s*select\b/i.test(typeof stmt === "string" ? stmt : stmt.sql);

  const overrides: Partial<Client> = {
    execute: ((stmt: InStatement, args?: never) =>
      isRead(stmt) ? client.execute(stmt as never, args) : locked(() => client.execute(stmt as never, args))) as Client["execute"],
    batch: (stmts, mode) => (mode === "read" ? client.batch(stmts, mode) : locked(() => client.batch(stmts, mode))),
    migrate: (stmts) => locked(() => client.migrate(stmts)),
    executeMultiple: (sql) => locked(() => client.executeMultiple(sql)),
    transaction: async (mode?: TransactionMode) => {
      if (mode === "read") return client.transaction(mode);
      const release = await lock();
      let tx: Transaction;
      try {
        tx = await client.transaction(mode);
      } catch (e) {
        release();
        throw e;
      }
      // The turn ends when the transaction does, however it ends.
      const ending = (name: "commit" | "rollback") => async () => {
        try {
          return await tx[name]();
        } finally {
          release();
        }
      };
      const commit = ending("commit");
      const rollback = ending("rollback");
      const close = () => {
        try {
          tx.close();
        } finally {
          release();
        }
      };
      return new Proxy(tx, {
        get(target, prop) {
          if (prop === "commit") return commit;
          if (prop === "rollback") return rollback;
          if (prop === "close") return close;
          const value = Reflect.get(target, prop, target);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
    },
  };

  // The client keeps private fields, so its own methods run bound to it.
  return new Proxy(client, {
    get(target, prop) {
      if (prop in overrides) return overrides[prop as keyof Client];
      const value = Reflect.get(target, prop, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}
