/**
 * Inline head script. Where storage is switched off (strict privacy settings, some in-app browsers) reading
 * `localStorage` throws and takes the page down with it; those visitors get an in-memory stand-in for the
 * visit. Where it is full (Safari's Private Browsing gives little room) a write throws in the middle of an unrelated action:
 * it is dropped instead, the page goes on, and `STORAGE_FULL` lets the app say so once. Runs before any other script.
 */
export const STORAGE_FULL = "app:storage-full";
export const storageGuardScript = `(function(){function m(){var d=Object.create(null);return{getItem:function(k){k=String(k);return k in d?d[k]:null},setItem:function(k,v){d[String(k)]=String(v)},removeItem:function(k){delete d[String(k)]},clear:function(){d=Object.create(null)},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}}}["localStorage","sessionStorage"].forEach(function(n){try{var s=window[n];s.getItem("x");if(s)return}catch(e){}try{Object.defineProperty(window,n,{value:m(),configurable:true})}catch(e){}});try{var p=window.Storage.prototype,w=p.setItem;p.setItem=function(k,v){try{w.call(this,k,v)}catch(e){if(!e||e.name!=="QuotaExceededError"&&e.code!==22)throw e;setTimeout(function(){window.dispatchEvent(new Event("${STORAGE_FULL}"))})}}}catch(e){}})();`;
