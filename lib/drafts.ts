/** Serializes overlapping saves. Each task reads the latest draft after the previous revision is acknowledged. */
export function createSaveQueue() {
  let tail:Promise<unknown>=Promise.resolve();
  return function enqueue<T>(save:()=>Promise<T>):Promise<T> {
    const result=tail.then(save,save);
    tail=result.catch(()=>undefined);
    return result;
  };
}
