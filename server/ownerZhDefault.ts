import { brandFeature, currentBrand } from "./brand";
export const OWNER_ZH_DEFAULT_KEY = "owner.zhDefault";
export async function ownerZhDefault(): Promise<boolean> {
    try {
        return brandFeature(await currentBrand(), OWNER_ZH_DEFAULT_KEY, false);
    }
    catch {
        return false;
    }
}
