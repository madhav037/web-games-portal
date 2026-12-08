const registerScript = `if("serviceWorker"in navigator)addEventListener("load",function(){navigator.serviceWorker.register("/sw.js").catch(function(e){console.warn("The offline page is not available",e)})})`;

export function ServiceWorkerScript() {
  if (process.env.NODE_ENV !== 'production') return null;
  return <script dangerouslySetInnerHTML={{ __html: registerScript }} />;
}
