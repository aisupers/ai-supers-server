const NOW = "strftime('%s','now')*1000";
function slugifyTag(name) {
    return String(name).toLowerCase().replace(/[\s/_.]+/g, "-").replace(/^-+|-+$/g, "");
}
const q = (s) => (s === null || s === undefined ? "NULL" : `'${String(s).replace(/'/g, "''")}'`);
const n = (v) => (v === null || v === undefined ? "NULL" : Number(v));
const i18n = (map, zh, en) => {
    const out = {};
    if (zh !== undefined && zh !== null && String(zh).trim() !== "")
        out["zh-hans"] = String(zh);
    if (en !== undefined && en !== null && String(en).trim() !== "")
        out.en = String(en);
    for (const [k, v] of Object.entries(map || {})) {
        if (v !== undefined && v !== null && String(v).trim() !== "")
            out[k] = String(v);
    }
    return Object.keys(out).length ? q(JSON.stringify(out)) : "NULL";
};
const j = (o) => (o === null || o === undefined ? "NULL" : q(JSON.stringify(o)));
export function emitSql(pack, opts = {}) {
    const out = [];
    const only = (opts.only && opts.only.length) ? new Set(opts.only) : null;
    const want = (section) => !only || only.has(section);
    const keepProductIds = new Set((opts.keepProductIds || []).map(Number));
    const keepBookingSlugs = new Set(opts.keepBookingSlugs || []);
    const PSTATUS = opts.productStatus === "draft" ? "'draft',0" : "'active',1";
    const CUR = opts.currency || "USD";
    out.push("-- ============ 内容包：" + pack.key + "（" + pack.brandName + "）============");
    out.push("PRAGMA foreign_keys=OFF;");
    const clear = [];
    if ((pack.blogs || pack.blogCategories) && want("blogs"))
        clear.push("blog_post_categories", "blog_post_tags", "blogs", "blog_categories", "blog_tags");
    if (pack.knowledge && want("knowledge"))
        clear.push("knowledge_base");
    if ((pack.products || pack.productCategories) && (want("products") || want("categories")) && !keepProductIds.size) {
        clear.push("product_variants", "product_options", "products", "product_categories");
    }
    if (!opts.noClear)
        for (const t of clear)
            out.push(`DELETE FROM ${t};`);
    else if (clear.length)
        out.push(`-- 补丁模式：这几张表**不清空**（只覆盖同名的）：${clear.join(" / ")}`);
    for (const pc of (want("categories") ? pack.productCategories || [] : [])) {
        out.push(`INSERT OR REPLACE INTO product_categories (id,slug,name_zh,name_en,description,cover_url,sort_order,is_active,created_at) VALUES (` +
            `${n(pc.id)},${q(pc.slug)},${q(pc.zh)},${q(pc.en || pc.zh)},${q(pc.desc || "")},${q(pc.cover || null)},${n(pc.sort ?? pc.id)},1,${NOW});`);
    }
    for (const p of (want("products") ? pack.products || [] : [])) {
        if (keepProductIds.has(Number(p.id))) {
            out.push(`-- 跳过商品 #${p.id} ${p.nameZh}：站上已经有，默认不覆盖`);
            continue;
        }
        const imgs = p.images || (p.cover ? [p.cover] : []);
        const physical = p.physical === false ? 0 : (p.physical ? 1 : 0);
        const needShip = p.requiresShipping === false ? 0 : (p.requiresShipping === true ? 1 : physical);
        const priceStr = (Number(p.priceCents || 0) / 100).toFixed(2);
        out.push(`INSERT OR REPLACE INTO products (id,name,nameTranslations,name_zh,name_en,description,descriptionTranslations,description_zh,description_en,slug,type,price,status,isActive,price_cents,original_price_cents,currency,cover_url,images,category_id,is_physical,requires_shipping,stock,allow_backorder,sku,has_variants,sort_order,popular,tags,createdAt,updatedAt) VALUES (` +
            `${n(p.id)},${q(p.nameZh)},${i18n(p.nameI18n, p.nameZh, p.nameEn)},${q(p.nameZh)},${q(p.nameEn || p.nameZh)},${q(p.desc || "")},${i18n(p.descI18n, p.desc, p.descEn)},${q(p.desc || "")},${q(p.descEn || "")},${q(p.slug)},${q(physical ? "physical" : "service")},${q(priceStr)},${p.status === "draft" ? "'draft',0" : PSTATUS},${n(p.priceCents)},${n(p.originalPriceCents ?? null)},${q(p.currency || CUR)},${q(imgs[0] || null)},${j(imgs)},${n(p.categoryId ?? null)},${physical},${needShip},${n(p.stock ?? (physical ? 99 : 0))},${physical ? 0 : 0},${q(p.sku || null)},0,${n(p.sort ?? p.id)},${p.popular ? 1 : 0},${q(p.tags || null)},${NOW},${NOW});`);
        if (Array.isArray(p.options) && p.options.length && Array.isArray(p.variants) && p.variants.length) {
            const pid = `(SELECT id FROM products WHERE id=${n(p.id)} AND slug=${q(p.slug)})`;
            out.push(`DELETE FROM product_options WHERE product_id=${pid};`);
            out.push(`DELETE FROM product_variants WHERE product_id=${pid};`);
            p.options.forEach((o, i) => out.push(`INSERT INTO product_options (product_id,name,"values",sort_order,created_at) SELECT id,${q(o.name)},${j(o.values || [])},${(i + 1) * 10},${NOW} FROM products WHERE id=${n(p.id)} AND slug=${q(p.slug)};`));
            p.variants.forEach((v, i) => out.push(`INSERT INTO product_variants (product_id,title,option_values,price_cents,original_price_cents,stock,sku,image_url,weight_grams,is_active,sort_order,created_at,updated_at) SELECT ` +
                `id,${q(v.title || Object.values(v.optionValues || {}).join(" / "))},${j(v.optionValues || {})},${n(v.priceCents ?? null)},NULL,${n(v.stock ?? null)},${q(v.sku || null)},${q(v.imageUrl || null)},${n(v.weightGrams ?? null)},1,${(i + 1) * 10},${NOW},${NOW} FROM products WHERE id=${n(p.id)} AND slug=${q(p.slug)};`));
            out.push(`UPDATE products SET has_variants=1 WHERE id=${n(p.id)} AND slug=${q(p.slug)};`);
        }
    }
    const pubN = Number.isFinite(opts.publishCourses) && opts.publishCourses > 0 ? opts.publishCourses : Infinity;
    const heldCourse = (c) => (pack.courses || []).indexOf(c) >= pubN;
    for (const c of (want("courses") ? pack.courses || [] : [])) {
        if ((pack.products || []).some((p) => p.courseId === c.id))
            continue;
        const slug = c.slug || `course-${c.id}`;
        const cents = Math.round(Number(c.price || 0) * 100);
        out.push(`INSERT INTO products (name,name_zh,name_en,description,description_zh,description_en,slug,type,price,status,isActive,price_cents,currency,cover_url,images,is_physical,requires_shipping,stock,allow_backorder,has_variants,sort_order,entitlement_type,duration_days,createdAt,updatedAt) SELECT ` +
            `${q(c.title)},${q(c.title)},${q(c.titleEn || c.title)},${q(c.description || "")},${q(c.description || "")},${q(c.descriptionEn || c.description || "")},` +
            `${q(slug)},'course',${q((cents / 100).toFixed(2))},${heldCourse(c) ? "'draft',0" : PSTATUS},${n(cents)},${q(c.currency || CUR)},${q(c.cover)},${j(c.cover ? [c.cover] : [])},` +
            `0,0,0,0,0,${n(c.sort ?? c.id)},${q("product:" + slug)},365,${NOW},${NOW} WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug = ${q(slug)});`);
    }
    for (const c of (want("courses") ? pack.courses || [] : [])) {
        const own = (pack.products || []).find((p) => p.courseId === c.id);
        const slug = own ? own.slug : (c.slug || `course-${c.id}`);
        const pub = heldCourse(c) || (c.status && c.status !== "published") ? 0 : 1;
        const cm = `(SELECT id FROM communities WHERE slug = ${q(slug)})`;
        const mod = `(SELECT id FROM learn_modules WHERE community_id = ${cm} ORDER BY id LIMIT 1)`;
        out.push(`INSERT OR IGNORE INTO communities (slug,name_zh,name_en,description_zh,description_en,cover_url,auto_approve,is_active,sort_order,createdAt,updatedAt) VALUES (` +
            `${q(slug)},${q(c.title)},${q(c.titleEn || c.title)},${q(c.description || null)},${q(c.descriptionEn || null)},${q(c.cover || null)},1,1,${n(c.sort ?? c.id)},${NOW},${NOW});`);
        out.push(`UPDATE products SET community_slug = ${q(slug)} WHERE slug = ${q(slug)} AND (community_slug IS NULL OR community_slug = '');`);
        out.push(`UPDATE products SET entitlement_type = ${q("product:" + slug)} WHERE slug = ${q(slug)} AND (entitlement_type IS NULL OR entitlement_type = '' OR entitlement_type = 'course') AND NOT EXISTS (SELECT 1 FROM entitlements e WHERE e.type = COALESCE(products.entitlement_type, ''));`);
        out.push(`INSERT INTO learn_modules (community_id,title_zh,title_en,titleTranslations,description_zh,description_en,descriptionTranslations,cover_url,sort_order,is_published,createdAt,updatedAt) SELECT ` +
            `${cm},${q(c.title)},${q(c.titleEn || c.title)},${j(c.titleT || { "zh-hans": c.title, en: c.titleEn || c.title })},${q(c.description || null)},${q(c.descriptionEn || null)},` +
            `${j(c.descriptionT || { "zh-hans": c.description, en: c.descriptionEn || c.description })},${q(c.cover || null)},0,${pub},${NOW},${NOW} WHERE NOT EXISTS (SELECT 1 FROM learn_modules WHERE community_id = ${cm});`);
        let li = 0;
        for (const l of c.lessons || []) {
            const t = l.type === "video" || !l.type ? "video" : l.type === "quiz" ? "quiz" : "text";
            out.push(`INSERT INTO learn_lessons (module_id,title_zh,title_en,titleTranslations,type,body_md,video_duration_sec,sort_order,is_published,createdAt,updatedAt) SELECT ` +
                `${mod},${q(l.title)},${q(l.titleEn || l.title)},${j({ "zh-hans": l.title, en: l.titleEn || l.title })},${q(t)},${q(l.content || null)},${n((l.duration ?? 15) * 60)},${n(li)},${pub},${NOW},${NOW} ` +
                `WHERE NOT EXISTS (SELECT 1 FROM learn_lessons WHERE module_id = ${mod} AND sort_order = ${n(li)});`);
            li++;
        }
    }
    for (const bc of (want("blogs") ? pack.blogCategories || [] : [])) {
        out.push(`INSERT OR IGNORE INTO blog_categories (slug,name_zh,name_en,description_zh,description_en,sort_order,created_at) VALUES (` +
            `${q(bc.slug)},${q(bc.zh)},${q(bc.en || bc.zh)},${q(bc.descZh || "")},${q(bc.descEn || "")},${n(bc.sort ?? 0)},${NOW});`);
    }
    let bid = 1;
    for (const b of (want("blogs") ? pack.blogs || [] : [])) {
        out.push(`INSERT OR REPLACE INTO blogs (id,slug,title_zh,title_en,title_translations,summary_zh,summary_en,summary_translations,teaser_zh,teaser_en,body_translations,cover_image,category,tags,author_name,reading_minutes,seo_title_zh,seo_desc_zh,seo_title_en,seo_desc_en,status,view_count,published_at,createdAt,updatedAt) VALUES (` +
            `${n(b.id ?? bid++)},${q(b.slug)},${q(b.titleZh)},${q(b.titleEn || "")},${i18n(b.titleI18n, b.titleZh, b.titleEn)},${q(b.summaryZh)},${q(b.summaryEn || "")},${i18n(b.summaryI18n, b.summaryZh, b.summaryEn)},${q(b.body || b.teaserZh || b.summaryZh)},${q(b.bodyEn || b.teaserEn || "")},${i18n(b.bodyI18n, b.body || b.teaserZh, b.bodyEn || b.teaserEn)},${q(b.cover)},${q(b.category || "")},${q((b.tags || []).join(","))},${q(b.author || pack.brandName)},${n(b.minutes ?? 6)},${q(b.titleZh)},${q(b.summaryZh)},${q(b.seoTitleEn || b.titleEn || "")},${q(b.seoDescEn || b.summaryEn || "")},${q("published")},${0},${NOW},${NOW},${NOW});`);
    }
    {
        const tagSeen = new Map();
        for (const b of (want("blogs") ? pack.blogs || [] : [])) {
            if (b.category) {
                out.push(`INSERT OR REPLACE INTO blog_post_categories (post_id,category_id) ` +
                    `SELECT b.id, c.id FROM blogs b, blog_categories c WHERE b.slug=${q(b.slug)} AND c.slug=${q(b.category)};`);
            }
            for (const raw of b.tags || []) {
                const t = typeof raw === "string" ? raw : String(raw?.zh || "");
                const tagEn = typeof raw === "string" ? "" : String(raw?.en || "");
                if (!t)
                    continue;
                if (!tagSeen.has(t)) {
                    const slug = slugifyTag(t);
                    tagSeen.set(t, slug);
                    out.push(`INSERT OR IGNORE INTO blog_tags (slug,name_zh,name_en,created_at) ` +
                        `SELECT ${q(slug)},${q(t)},${q(tagEn)},${NOW} WHERE NOT EXISTS (SELECT 1 FROM blog_tags WHERE slug=${q(slug)});`);
                }
                const slug = tagSeen.get(t);
                out.push(`INSERT OR REPLACE INTO blog_post_tags (post_id,tag_id) ` +
                    `SELECT b.id, t.id FROM blogs b, blog_tags t WHERE b.slug=${q(b.slug)} AND t.slug=${q(slug)};`);
            }
        }
    }
    for (const k of (want("knowledge") ? pack.knowledge || [] : [])) {
        const langs = k.langs || {};
        const valid = Object.entries(langs)
            .filter(([, t]) => String(t?.title || "").trim() && String(t?.content || "").trim());
        const baseLang = k.language || (valid.length ? "zh-hans" : "both");
        out.push(`INSERT OR IGNORE INTO knowledge_base (title,content,category,language,is_active,priority,createdAt,updatedAt) VALUES (` +
            `${q(k.title)},${q(k.content)},${q(k.category || "general")},${q(baseLang)},1,${n(k.priority ?? 5)},${NOW},${NOW});`);
        for (const [lc, t] of valid) {
            out.push(`INSERT OR IGNORE INTO knowledge_base (title,content,category,language,is_active,priority,createdAt,updatedAt) VALUES (` +
                `${q(t.title)},${q(t.content)},${q(k.category || "general")},${q(lc)},1,${n(k.priority ?? 5)},${NOW},${NOW});`);
        }
    }
    for (const lp of (want("legal") ? pack.legal || [] : [])) {
        out.push(`INSERT OR IGNORE INTO legal_pages (kind,language,title,body_md,created_at,updated_at) VALUES (` +
            `${q(lp.kind)},${q(lp.language || "zh-hans")},${q(lp.title)},${q(lp.body)},${NOW},${NOW});`);
    }
    const keep = new Set(opts.keepPages || []);
    for (const pg of (want("pages") ? pagesOf(pack) : [])) {
        if (keep.has(pg.slug)) {
            out.push(`-- 跳过页面 ${pg.slug}：站上已有手写版本，不覆盖`);
            continue;
        }
        const content = JSON.stringify({ version: 1, root: { id: "root", type: "Page", children: pg.blocks } });
        out.push(`INSERT OR REPLACE INTO pages (slug,title,status,seo_title,seo_description,noindex,created_at,updated_at,locale) VALUES (` +
            `${q(pg.slug)},${q(pg.title)},'published',${q(pg.seoTitle || pg.title)},${q(pg.seoDesc || "")},0,${NOW},${NOW},'zh-hans');`);
        out.push(`INSERT OR REPLACE INTO page_versions (page_id,version_no,content_json,note,created_at,title,seo_title,seo_description,noindex) ` +
            `SELECT id,1,${q(content)},'模板初始版本',${NOW},${q(pg.title)},${q(pg.seoTitle || pg.title)},${q(pg.seoDesc || "")},0 FROM pages WHERE slug=${q(pg.slug)} AND locale='zh-hans';`);
        out.push(`UPDATE pages SET published_version_id=(SELECT id FROM page_versions WHERE page_id=(SELECT id FROM pages WHERE slug=${q(pg.slug)} AND locale='zh-hans') ORDER BY id DESC LIMIT 1) ` +
            `WHERE slug=${q(pg.slug)} AND locale='zh-hans';`);
    }
    for (const bt of (want("booking") ? pack.bookingTypes || [] : [])) {
        if (keepBookingSlugs.has(bt.slug)) {
            out.push(`-- 跳过预约类型 ${bt.slug}：站上已经有，默认不覆盖`);
            continue;
        }
        out.push(`INSERT OR REPLACE INTO booking_types (slug,require_invite,name_zh,name_en,description_zh,description_en,duration_minutes,buffer_before_min,buffer_after_min,price_cents,availability_json,timezone,allow_multiple,status,created_at,updated_at) VALUES (` +
            `${q(bt.slug)},0,${q(bt.nameZh)},${q(bt.nameEn || bt.nameZh)},${q(bt.descZh || "")},${q(bt.descEn || bt.descZh || "")},` +
            `${n(bt.minutes ?? 90)},${n(bt.bufferBefore ?? 0)},${n(bt.bufferAfter ?? 0)},${n(bt.priceCents ?? 0)},` +
            `${q(JSON.stringify(bt.availability || {}))},${q(bt.timezone || "Asia/Shanghai")},${bt.allowMultiple ? 1 : 0},'active',${NOW},${NOW});`);
    }
    const keepSet = new Set(opts.keepSettings || []);
    for (const [k, v] of Object.entries(want("settings") ? pack.settings || {} : {})) {
        if (keepSet.has(k)) {
            out.push(`-- 跳过设置 ${k}：站上已经配过，不覆盖`);
            continue;
        }
        out.push(`INSERT OR REPLACE INTO system_settings (setting_key,value,description,updatedAt) VALUES (` +
            `${q(k)},${q(String(v))},'内容包设置',${NOW});`);
    }
    out.push("PRAGMA foreign_keys=ON;");
    return out.join("\n");
}
export function pagesOf(pack) {
    if (pack.pages)
        return pack.pages;
    const a = pack.about;
    if (!a)
        return [];
    const brand = pack.brandName;
    const pages = [
        {
            slug: "about",
            title: `关于${brand}`,
            seoTitle: `关于${brand}`,
            seoDesc: a.sub || "",
            blocks: [
                { id: "h", type: "Hero", props: { title: a.headline, subtitle: a.sub, ctaText: a.ctaText || "看看我们提供什么", ctaHref: a.ctaHref || "/shop" } },
                { id: "r", type: "RichText", props: { html: (a.story || []).map((p) => `<p>${p}</p>`).join("") } },
                { id: "f", type: "Features", props: { title: a.valuesTitle || "我们坚持的几件事", items: a.values || [] } },
                { id: "c", type: "CTA", props: { title: a.ctaTitle || "有问题随时找我们", subtitle: a.ctaSub || "留言通常一个工作日内回复。", buttonText: "联系我们", buttonHref: "/contact", background: "primary" } },
            ],
        },
        {
            slug: "contact",
            title: `联系${brand}`,
            seoTitle: `联系${brand}`,
            seoDesc: `联系${brand}：咨询、合作与售后。`,
            blocks: [
                { id: "h", type: "Hero", props: { title: "联系我们", subtitle: a.contactSub || "有任何问题，填下面的表单，我们会尽快回复。", ctaText: "", ctaHref: "" } },
                { id: "form", type: "ContactForm", props: { title: "给我们留言", subtitle: "留下联系方式，我们一个工作日内回复。", successMessage: "收到了，我们会尽快联系你。", formSlug: "" } },
                ...(a.faq && a.faq.length ? [{ id: "faq", type: "FAQ", props: { title: "常见问题", items: a.faq } }] : []),
            ],
        },
    ];
    return pages;
}
