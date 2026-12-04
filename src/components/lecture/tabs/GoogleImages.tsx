"use client";

export function GoogleImages({ topic, hasImages = false }: { topic: string; hasImages?: boolean }) {
  if (!topic) return null;
  const id = process.env.NEXT_PUBLIC_GOOGLE_IMAGE_ENGINE_ID;
  // Isolate the search provider from the private study page. Only the topic enters the frame.
  const query = JSON.stringify(topic).replace(/</g, "\\u003c");
  const embed = id && /^[a-zA-Z0-9:_-]+$/.test(id) ? `<!doctype html><meta name="referrer" content="no-referrer"><div id="results"></div>
    <script>window.__gcse={parsetags:"explicit",callback:function(){var api=google.search.cse.element;
    api.render({div:"results",tag:"searchresults-only",gname:"medical",attributes:{enableImageSearch:true,defaultToImageSearch:true,disableWebSearch:true,autoSearchOnLoad:false}});
    api.getElement("medical").execute(${query});}};</script>
    <script async src="https://cse.google.com/cse.js?cx=${encodeURIComponent(id)}"></script>` : "";
  return <div>
    {embed && <iframe title={`Google image results for ${topic}`} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" className="h-96 w-full border-0" loading="lazy" srcDoc={embed} />}
    {!embed && !hasImages && <p className="text-xs text-muted">No licensed reference image matched this point closely. The link opens Google Images for more results.</p>}
    <a className="text-xs font-semibold text-teal underline" target="_blank" rel="noreferrer" href={`https://www.google.com/search?udm=2&q=${encodeURIComponent(topic)}`}>More images on Google Images</a>
  </div>;
}
