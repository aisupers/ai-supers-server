let _controlDb: D1Database | undefined;
export function setPlatformControlDb(db: D1Database | undefined) {
    _controlDb = db;
}
export function getPlatformControlDb(): D1Database | undefined {
    return _controlDb;
}
let _rawEnv: any;
export function setRawWorkerEnv(env: any) { _rawEnv = env; }
export function getRawWorkerEnv(): any { return _rawEnv; }
