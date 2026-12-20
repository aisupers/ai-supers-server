import { isOssBuild } from "../shared/ossBuild";
export function ossRunningVersion(env: any): string {
    ;
    const v = String(env?.CF_VERSION_METADATA?.tag || "");
    return /^\d{1,4}\.\d{1,4}\.\d{1,6}(-[0-9A-Za-z.]{1,20})?$/.test(v) ? v : "";
}
