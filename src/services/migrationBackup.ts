// Keep backups in the source database under compound keys. Numeric slots
// and named snapshots retain their original keys and IndexedDB version.
type Key = number | string
type RecordValue = Record<string,unknown>

function transaction<T>(db:IDBDatabase, table:string, operation:(store:IDBObjectStore,done:(v:T)=>void)=>void){
  return new Promise<T>((resolve,reject)=>{
    const tx=db.transaction(table,'readwrite')
    let result:T
    tx.oncomplete=()=>resolve(result)
    tx.onabort=()=>reject(tx.error??new Error('Save changed during migration'))
    operation(tx.objectStore(table),value=>{result=value})
  })
}

function range(source:Key){
  return IDBKeyRange.bound(['migration',source,0],['migration',source,Number.MAX_SAFE_INTEGER])
}

export function latestBackup(db:IDBDatabase,table:string,source:Key){
  return transaction<unknown>(db,table,(store,done)=>{
    const cursor=store.openCursor(range(source),'prev')
    cursor.onsuccess=()=>done(cursor.result?.value.original)
  })
}

// Wait for commit before invoking even the first migration. Keep prior revisions
// when a slot is reused, but don't duplicate a backup after a failed retry.
export function backup(db:IDBDatabase,table:string,source:Key,original:unknown){
  return transaction<void>(db,table,(store,done)=>{
    const cursor=store.openCursor(range(source),'prev')
    cursor.onsuccess=()=>{
      const last=cursor.result?.value
      if(last&&JSON.stringify(last.original)===JSON.stringify(original))return done()
      const revision=(last?.revision??0)+1
      const key=['migration',source,revision]
      const record={revision,original,createdAt:Date.now()}
      if(store.keyPath==='slot')store.add({...record,slot:key})
      else store.add(record,key)
      done()
    }
  })
}

// A second tab may have saved or deleted this slot while we were validating.
export function commitMigration(db:IDBDatabase,table:string,source:Key,original:unknown,updated:RecordValue){
  return transaction<void>(db,table,(store,done)=>{
    const current=store.get(source)
    current.onsuccess=()=>{
      if(JSON.stringify(current.result)!==JSON.stringify(original)){
        // Concurrent readers can finish the same deterministic upgrade together.
        const target=store.keyPath==='slot'?{...updated,slot:source}:updated
        if(JSON.stringify(current.result)===JSON.stringify(target))return done()
        return store.transaction.abort()
      }
      if(store.keyPath==='slot')store.put({...updated,slot:source})
      else store.put(updated,source)
      done()
    }
  })
}
