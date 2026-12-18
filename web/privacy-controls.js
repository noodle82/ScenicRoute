export async function deleteSavedData({names,store,storage}){
 await Promise.allSettled([...names.pending.values()]);await store.clear();
 const keys=Array.from({length:storage.length},(_,i)=>storage.key(i)).filter(key=>key?.startsWith('scenic-'));for(const key of keys)storage.removeItem(key);
}
export function privacyControls(names,store){const button=document.getElementById('deleteSavedData');if(!button)return;button.addEventListener('click',async()=>{if(!confirm('Delete saved players, ages, name pronunciations, generated name audio and preferences from this app?'))return;button.disabled=true;button.textContent='Deleting saved data…';try{await deleteSavedData({names,store,storage:localStorage});location.reload();}catch{button.disabled=false;button.textContent='Try deleting saved data again';}});}
