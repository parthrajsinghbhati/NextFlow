type Run = { id:string; status:string; updatedAt?:string; snapshotNodes?:unknown; executions?:unknown[] };

export function hasCurrentRunDetails(summary: Run, detail?: Run): boolean {
  return Boolean(detail && Array.isArray(detail.snapshotNodes) && summary.id===detail.id &&
    summary.updatedAt && summary.updatedAt===detail.updatedAt && summary.status===detail.status);
}

export function mergeRunSummary<T extends Run>(summary: T, detail?: T): T & {detailsLoaded:boolean} {
  if(detail&&Array.isArray(detail.snapshotNodes)&&!acceptRunDetails(summary,detail))return {...detail,detailsLoaded:true};
  return hasCurrentRunDetails(summary,detail)
    ? {...detail!,...summary,executions:detail!.executions,detailsLoaded:true}
    : {...summary,detailsLoaded:false};
}

/** A slow response from an active run must not replace a newer terminal result. */
export function acceptRunDetails(incoming: Run, current?: Run): boolean {
  if(!current)return true;
  const next=Date.parse(incoming.updatedAt||''),previous=Date.parse(current.updatedAt||'');
  if(Number.isFinite(previous)&&(!Number.isFinite(next)||next<previous))return false;
  if(next===previous&&!['pending','running'].includes(current.status)&&['pending','running'].includes(incoming.status))return false;
  return true;
}
