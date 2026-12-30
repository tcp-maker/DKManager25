/** Experimental versioned synchronous LZ codec, original implementation.
 * Byte stream: 0..127 = literal run (token+1 bytes); 128..254 = copy
 * (token-128+4 bytes and varint distance); 255 = copy of 131+varint
 * bytes followed by varint distance. Copies may overlap.
 * No external libraries or asynchronous writes. CRC32 detects accidental
 * corruption; not a cryptographic signature. Decoder bounds allocations.
 */
export const MAX_SAVE_BYTES=64*1024*1024;
const HASH_BITS=19,HASH_SIZE=1<<HASH_BITS,MAX_DISTANCE=1<<20;
const HASH_MULTIPLIER=0x9e3779b1;
const hashAt=(s:Uint8Array,i:number)=>
  (Math.imul((s[i]|s[i+1]<<8|s[i+2]<<16|s[i+3]<<24),HASH_MULTIPLIER)>>>0)>>>(32-HASH_BITS);
const table=new Uint32Array(256);
for(let n=0;n<256;n++){let v=n;for(let i=0;i<8;i++)v=(v&1)?(v>>>1)^0xedb88320:v>>>1;table[n]=v>>>0;}
export function crc32(bytes:Uint8Array):number{
  let c=0xffffffff;
  for(let i=0;i<bytes.length;i++)c=(c>>>8)^table[(c^bytes[i])&255];
  return (c^0xffffffff)>>>0;
}
export function compressSaveBytes(input:Uint8Array):Uint8Array{
  if(input.length>MAX_SAVE_BYTES)throw new Error('Gemning for stor til LZ-format');
  const hashes=new Int32Array(HASH_SIZE),longHashes=new Int32Array(HASH_SIZE);
  const longHash=(p:number)=>(Math.imul(hashAt(input,p)^Math.imul(hashAt(input,p+4),0x85ebca6b),HASH_MULTIPLIER)>>>0)>>>(32-HASH_BITS);
  const out=new Uint8Array(input.length+Math.ceil(input.length/128)+16);
  let o=0,i=0,literal=0;
  const varint=(value:number)=>{
    while(value>=128){out[o++]=(value&127)|128;value>>>=7;}
    out[o++]=value;
  };
  const emitLiterals=(end:number)=>{
    for(let start=literal;start<end;){
      const size=Math.min(128,end-start);out[o++]=size-1;
      out.set(input.subarray(start,start+size),o);o+=size;start+=size;
    }
  };
  while(i+4<=input.length){
    const h=hashAt(input,i),shortPrevious=hashes[h]-1;
    const lh=i+8<=input.length?longHash(i):-1;
    const longPrevious=lh>=0?longHashes[lh]-1:-1;
    hashes[h]=i+1;
    if(lh>=0)longHashes[lh]=i+1;
    let length=0,distance=0;
    for(const previous of [shortPrevious,longPrevious]){
      const dist=i-previous;
      if(previous<0||dist<=0||dist>MAX_DISTANCE||
        input[previous]!==input[i]||input[previous+1]!==input[i+1]||
        input[previous+2]!==input[i+2]||input[previous+3]!==input[i+3])continue;
      let candidate=4;
      while(i+candidate<input.length&&input[previous+candidate]===input[i+candidate])candidate++;
      if(candidate>length||(candidate===length&&dist<distance)){length=candidate;distance=dist;}
    }
    if(length<5){i++;continue;}
    emitLiterals(i);
    if(length<=130)out[o++]=128+length-4;
    else {out[o++]=255;varint(length-131);}
    varint(distance);
    const end=i+length;
    // Keep dictionary current even for matched data; bounded linear work.
    for(let p=i+1;p<end&&p+4<=input.length;p++){hashes[hashAt(input,p)]=p+1;if(p+8<=input.length)longHashes[longHash(p)]=p+1;}
    i=end;literal=end;
  }
  emitLiterals(input.length);
  return out.subarray(0,o);
}
export function decompressSaveBytes(input:Uint8Array,expectedBytes:number):Uint8Array{
  if(!Number.isSafeInteger(expectedBytes)||expectedBytes<0||expectedBytes>MAX_SAVE_BYTES)throw new Error('Ugyldig LZ-længde');
  if(input.length>expectedBytes+Math.ceil(expectedBytes/128)+16)throw new Error('Ugyldig LZ-payload');
  const out=new Uint8Array(expectedBytes);
  let pos=0,written=0;
  const varint=()=>{
    let value=0,multiplier=1;
    for(let j=0;j<4;j++){
      if(pos>=input.length)throw Error('Afkortet LZ-gemning');
      const b=input[pos++];
      value+=(b&127)*multiplier;
      if(!(b&128)){
        if(j>0&&(b&127)===0)throw Error('Ugyldig LZ-kode');
        return value;
      }
      multiplier*=128;
    }
    throw Error('Ugyldig LZ-kode');
  };
  while(pos<input.length){
    const token=input[pos++];
    if(token<128){
      const length=token+1;
      if(pos+length>input.length||written+length>out.length)throw Error('Ugyldig LZ-literal');
      out.set(input.subarray(pos,pos+length),written);pos+=length;written+=length;
    }else{
      const length=token===255?131+varint():token-128+4;
      const distance=varint();
      if(length<5||distance<=0||distance>MAX_DISTANCE||distance>written||written+length>out.length)throw Error('Ugyldig LZ-kopi');
      for(let j=0;j<length;j++,written++)out[written]=out[written-distance];
    }
  }
  if(written!==expectedBytes)throw Error('Afkortet LZ-gemning');
  return out;
}
// Fourteen bits per BMP character, restricted to unified CJK ideographs.
// The range U+4E00..U+8DFF contains no surrogates, controls, JSON escapes,
// or combining marks. All bytes round-trip exactly; padding is canonical.
const PAYLOAD_BASE=0x4e00,PAYLOAD_MASK=0x3fff;
export function saveBytesToText(data:Uint8Array):string{
  const parts:string[]=[];let chunk:number[]=[],bits=0,buffer=0;
  const push=(v:number)=>{chunk.push(PAYLOAD_BASE+v);if(chunk.length===8192){parts.push(String.fromCharCode(...chunk));chunk=[];}};
  for(let i=0;i<data.length;i++){
    buffer=(buffer<<8)|data[i];bits+=8;
    if(bits>=14){bits-=14;push((buffer>>>bits)&PAYLOAD_MASK);buffer&=(1<<bits)-1;}
  }
  if(bits)push(buffer<<(14-bits));
  if(chunk.length)parts.push(String.fromCharCode(...chunk));
  return parts.join('');
}
export function saveBytesFromText(data:string,bytes:number,maxBytes:number):Uint8Array{
  if(typeof data!=='string'||!Number.isSafeInteger(bytes)||bytes<0||bytes>maxBytes||
      data.length!==Math.ceil(bytes*8/14))throw Error('Ugyldig LZ-tekstlængde');
  const out=new Uint8Array(bytes);let written=0,bits=0,buffer=0;
  for(let i=0;i<data.length;i++){
    const v=data.charCodeAt(i)-PAYLOAD_BASE;
    if(v<0||v>PAYLOAD_MASK)throw Error('Ugyldigt LZ-teksttegn');
    buffer=(buffer<<14)|v;bits+=14;
    while(bits>=8&&written<bytes){bits-=8;out[written++]=(buffer>>>bits)&255;buffer&=(1<<bits)-1;}
  }
  if(written!==bytes||buffer!==0)throw Error('Ugyldig LZ-tekstpadding');
  return out;
}
