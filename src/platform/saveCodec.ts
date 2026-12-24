/**
 * Lossless dictionary packing for long careers. Repeated property names,
 * club names, event descriptions and category strings are stored once.
 * Small saves keep their original JSON format; legacy plain JSON always loads.
 * The codec is synchronous so a browser reload cannot outrun a save.
 */
const FORMAT = 'dkm-dictionary-1';
const PACK_THRESHOLD = 600000;

export const encodeGameSave = (state: unknown): string => {
  const raw = JSON.stringify(state);
  if (raw.length < PACK_THRESHOLD) return raw;
  const dictionary: string[] = [];
  const codes = new Map<string,string>();
  const code = (value:string):string => {
    const existing=codes.get(value);
    if(existing!==undefined)return existing;
    const next=dictionary.length.toString(36);
    dictionary.push(value);codes.set(value,next);
    return next;
  };
  const encode = (value:unknown):unknown => {
    if(typeof value==='string')return code(value);
    if(Array.isArray(value))return value.map(encode);
    if(value&&typeof value==='object'){
      const output:Record<string,unknown>={};
      for(const key of Object.keys(value))output[code(key)]=encode((value as Record<string,unknown>)[key]);
      return output;
    }
    return value;
  };
  // Normal JSON serialization semantics (undefined, dates, numeric values).
  const packed=JSON.stringify({format:FORMAT,dictionary,data:encode(JSON.parse(raw))});
  return packed.length<raw.length?packed:raw;
};

export const decodeGameSave = (serialized:string):unknown => {
  const parsed=JSON.parse(serialized);
  if(!parsed||typeof parsed!=='object'||parsed.format!==FORMAT)return parsed;
  if(!Array.isArray(parsed.dictionary)||!parsed.dictionary.every((value:unknown)=>typeof value==='string')
    ||!Object.prototype.hasOwnProperty.call(parsed,'data'))throw new Error('Ugyldig komprimeret gemning');
  const dictionary=parsed.dictionary as string[];
  const expand = (value:string):string => {
    if(!/^[0-9a-z]+$/.test(value))throw new Error('Ugyldig gemmekode');
    const index=parseInt(value,36);
    if(!Number.isSafeInteger(index)||index<0||index>=dictionary.length||index.toString(36)!==value)
      throw new Error('Ukendt gemmekode');
    return dictionary[index];
  };
  const decode=(value:unknown):unknown=>{
    if(typeof value==='string')return expand(value);
    if(Array.isArray(value))return value.map(decode);
    if(value&&typeof value==='object'){
      const output:Record<string,unknown>={};
      for(const key of Object.keys(value))Object.defineProperty(output,expand(key),{
        value:decode((value as Record<string,unknown>)[key]),enumerable:true,writable:true,configurable:true,
      });
      return output;
    }
    return value;
  };
  return decode(parsed.data);
};
