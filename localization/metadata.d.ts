export const metadataTerms: Record<string,Record<string,string>>;
export function setContentTranslations(rows?:Array<{kind:string;key:string;title:string}>):void;
export function metadataLabel<T>(kind:string,value:T,culture:string):T;
