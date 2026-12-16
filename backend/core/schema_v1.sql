CREATE TABLE IF NOT EXISTS devices (router TEXT, mac TEXT, profile TEXT, first_seen INTEGER, last_seen INTEGER, addresses TEXT DEFAULT '[]', observed INTEGER DEFAULT 0, PRIMARY KEY(router,mac));

CREATE TABLE IF NOT EXISTS device_events (router TEXT, mac TEXT, ts INTEGER, addresses TEXT, PRIMARY KEY(router,mac,ts));

CREATE TABLE IF NOT EXISTS device_traffic (router TEXT, mac TEXT, ts INTEGER, bytes INTEGER, PRIMARY KEY(router,mac,ts));

CREATE TABLE IF NOT EXISTS device_scan (router TEXT PRIMARY KEY, ts INTEGER);

CREATE TABLE IF NOT EXISTS notices (id INTEGER PRIMARY KEY AUTOINCREMENT,router TEXT, ts INTEGER, category TEXT, message TEXT, seen INTEGER DEFAULT 0);

CREATE INDEX IF NOT EXISTS notices_by_router ON notices(router,id);

CREATE TABLE IF NOT EXISTS operations (router TEXT PRIMARY KEY,limits TEXT DEFAULT '{}', active TEXT DEFAULT '{}', observed TEXT DEFAULT '{}');

CREATE TABLE IF NOT EXISTS snapshots (
            id INTEGER PRIMARY KEY AUTOINCREMENT, router TEXT, created INTEGER,
            kind TEXT, operator TEXT, state TEXT, payload BLOB NOT NULL);

CREATE INDEX IF NOT EXISTS by_router ON snapshots(router,kind,id);

CREATE TABLE IF NOT EXISTS confirmations (
            router TEXT PRIMARY KEY, version INTEGER UNIQUE NOT NULL,
            deadline INTEGER NOT NULL, digest TEXT NOT NULL DEFAULT '');

CREATE TABLE IF NOT EXISTS history (router TEXT, ts INTEGER, data TEXT, PRIMARY KEY(router, ts));

CREATE TABLE IF NOT EXISTS rollup (router TEXT, span INTEGER, ts INTEGER, data TEXT, PRIMARY KEY(router, span, ts));

CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, created REAL NOT NULL, data TEXT NOT NULL);

CREATE INDEX IF NOT EXISTS audit_time ON audit(created);

CREATE INDEX IF NOT EXISTS device_events_ts ON device_events(ts);

CREATE INDEX IF NOT EXISTS device_traffic_ts ON device_traffic(ts);

CREATE INDEX IF NOT EXISTS history_ts ON history(ts);

CREATE INDEX IF NOT EXISTS rollup_span_ts ON rollup(span,ts);
