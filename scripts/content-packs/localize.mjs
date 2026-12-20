const trLine = (map, line) => {
    if (map[line] != null)
        return map[line];
    const h = /^(#\s*)(.+)$/.exec(line);
    if (h && map[h[2].trim()] != null)
        return h[1] + map[h[2].trim()];
    const i = line.indexOf(" | ");
    if (i > 0) {
        const left = line.slice(0, i).trim();
        if (map[left] != null)
            return map[left] + line.slice(i);
    }
    return line;
};
const trStr = (map, s) => {
    if (typeof s !== "string" || !s)
        return s;
    if (map[s] != null)
        return map[s];
    if (s.includes("\n"))
        return s.split("\n").map((l) => trLine(map, l)).join("\n");
    return trLine(map, s);
};
const walk = (map, v) => {
    if (typeof v === "string")
        return trStr(map, v);
    if (Array.isArray(v))
        return v.map((x) => walk(map, x));
    if (v && typeof v === "object") {
        const o = {};
        for (const [k, x] of Object.entries(v))
            o[k] = /(href|Href|src|Src|image|Image|slug|id|type)$/.test(k) || k === "id" ? x : walk(map, x);
        return o;
    }
    return v;
};
export function localizePack(pack, locale) {
    const loc = String(locale || "").toLowerCase();
    const map = pack?.i18n?.[loc] || (loc.startsWith("zh") ? pack?.i18n?.["zh-hans"] : null);
    if (!map)
        return pack;
    return {
        ...pack,
        brandName: map[pack.brandName] || pack.brandName,
        about: pack.about ? walk(map, pack.about) : pack.about,
        pages: (pack.pages || []).map((pg) => ({ ...pg, title: trStr(map, pg.title), seoTitle: trStr(map, pg.seoTitle), seoDesc: trStr(map, pg.seoDesc), blocks: walk(map, pg.blocks) })),
    };
}
