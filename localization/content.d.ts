export type ContentLabel={kind:string;key:string;title:string};
export function readContentPages(readPage:(page:number)=>Promise<{items?:ContentLabel[];hasMore?:boolean}>):Promise<ContentLabel[]>;
