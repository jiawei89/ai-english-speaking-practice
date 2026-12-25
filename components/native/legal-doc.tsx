// One document layout for the site's policy pages: a quiet title block, a
// table-of-contents list when the page has more than three sections, then the
// policy's sections in content order. Each policy page composes this with its
// own approved copy; no policy copy is written here.
import { Section } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/render-inline";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";

type Item = { title: string; body: string };
type DocSection = { id: string; title: string; body: string; items?: Item[] };
type Doc = { title: string; h1: string; heroText: string; sections?: DocSection[] };

export function LegalDoc({ route, content, config }: NativeRouteProps) {
  const language = config.language || "en";
  const strings = uiStringsFor(language);
  const doc = content as unknown as Doc;
  const sections = doc.sections ?? [];
  const withToc = sections.length > 3;
  return (
    <>
      <SiteHeader
        route={route.path}
        brand={{ brandName: config.brandName, brandLogo: config.brandLogo }}
        nav={config.nav}
        language={language}
      />
      <main id="main">
        <div className="ss-wrap ss-doc-head">
          <h1>{doc.h1}</h1>
          <p className="ss-lede">{doc.heroText}</p>
        </div>
        <article className="ss-wrap ss-doc-body">
          {withToc ? (
            <nav className="ss-toc" aria-label={strings.tocAria}>
              <ul>
                {sections.map((s) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`}>{s.title}</a>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
          {sections.map((s) => (
            <Section key={s.id} id={s.id} title={s.title} lead={renderCopy(s.body, s.id)}>
              {s.items?.length ? (
                <ul className="ss-doc-items">
                  {s.items.map((item, i) => (
                    <li key={i}>
                      <strong>{item.title}.</strong> {renderCopy(item.body, `${s.id}-${i}`)}
                    </li>
                  ))}
                </ul>
              ) : null}
            </Section>
          ))}
        </article>
      </main>
      <SiteFooter
        brand={{ brandName: config.brandName, brandLogo: config.brandLogo }}
        footerGroups={config.footerGroups}
        footerNote={config.footerNote}
      />
    </>
  );
}
