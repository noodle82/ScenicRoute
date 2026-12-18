const owners=new WeakMap(),bound=new WeakSet();
export function showDialog(dialog,opener){
 if(dialog.open)return;
 owners.set(dialog,opener);
 if(!bound.has(dialog)){
  dialog.addEventListener('close',()=>{
   // A delayed close event must not steal focus from a reopened panel.
   if(dialog.open)return;
   const target=owners.get(dialog);
   if(target?.isConnected&&!target.disabled)target.focus({preventScroll:true});
  });
  bound.add(dialog);
 }
 // Touch Safari otherwise remembers the nearest tabindex ancestor rather than
 // the button and restores focus to that entire section when the panel closes.
 opener?.focus({preventScroll:true});
 dialog.showModal();
}
