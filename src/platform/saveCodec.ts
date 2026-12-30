/**
 * Lossless dictionary packing for long careers. Repeated property names,
 * club names, event descriptions and category strings are stored once.
 * Small saves keep their original JSON format; legacy plain JSON always loads.
 * The codec is synchronous so a browser reload cannot outrun a save.
 */
import {MAX_SAVE_BYTES,compressSaveBytes,decompressSaveBytes,saveBytesToText,saveBytesFromText,crc32} from './saveCompression';
const FORMAT = 'dkm-dictionary-1';
const LZ_FORMAT = 'dkm-lz-1';
const PACK_THRESHOLD = 600000;

export const encodeGameSave = (state: unknown): string => {
  const raw = JSON.stringify(state);
  if (raw.length < PACK_THRESHOLD) return raw;
  // UTF-8 bytes represent the exact JSON serialization. Strong compression
  // returns directly; otherwise compare with legacy dictionary packing.
  let compressed:string|undefined;
  const bytes=new TextEncoder().encode(raw);
  if(bytes.length<=MAX_SAVE_BYTES){
    const packedBytes=compressSaveBytes(bytes);
    const payload=saveBytesToText(packedBytes);
    compressed=JSON.stringify({format:LZ_FORMAT,encoding:"base16384-1",bytes:bytes.length,packedBytes:packedBytes.length,crc32:crc32(bytes),payload});
    if(compressed.length<=raw.length*0.4)return compressed;
  }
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
    if(value&&typeof value==='object')return Object.fromEntries(
      Object.entries(value).map(([key,item])=>[code(key),encode(item)]));
    return value;
  };
  // Normal JSON serialization semantics (undefined, dates, numeric values).
  const packed=JSON.stringify({format:FORMAT,dictionary,data:encode(JSON.parse(raw))});
  const legacy=packed.length<raw.length?packed:raw;
  return compressed&&compressed.length<legacy.length?compressed:legacy;
};

export const decodeGameSave = (serialized:string):unknown => {
  const parsed=JSON.parse(serialized);
  if(parsed&&typeof parsed==='object'&&parsed.format===LZ_FORMAT){
    const n=parsed.bytes;
    if(parsed.encoding!=="base16384-1"||!Number.isSafeInteger(n)||n<0||n>MAX_SAVE_BYTES||
      !Number.isSafeInteger(parsed.crc32)||parsed.crc32<0||parsed.crc32>0xffffffff)throw Error('Ugyldig komprimeret gemning');
    const payload=saveBytesFromText(parsed.payload,parsed.packedBytes,n+Math.ceil(n/128)+16);
    const bytes=decompressSaveBytes(payload,n);
    if(crc32(bytes)!==parsed.crc32)throw Error('Kontrolsum for gemning stemmer ikke');
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  }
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
    if(value&&typeof value==='object')return Object.fromEntries(
      Object.entries(value).map(([key,item])=>[expand(key),decode(item)]));
    return value;
  };
  return decode(parsed.data);
};
