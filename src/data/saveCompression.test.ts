import assert from 'node:assert/strict';
import {it} from 'node:test';
import {compressSaveBytes,decompressSaveBytes,saveBytesToText,saveBytesFromText,crc32,MAX_SAVE_BYTES} from '../platform/saveCompression';
import {decodeGameSave,encodeGameSave} from '../platform/saveCodec';

it('roundtrips deterministic byte sequences, literal boundaries, long overlapping matches and text padding',()=>{
  let seed=1234567;
  const rand=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return seed&255;};
  for(const n of [0,1,2,3,4,5,7,8,13,14,15,127,128,129,130,131,132,255,256,257,1024,32768,100000,1048600]){
    const random=Uint8Array.from({length:n},rand);
    for(const input of [random,new Uint8Array(n).fill(42),Uint8Array.from({length:n},(_,i)=>i%17)]){
      const packed=compressSaveBytes(input);
      const text=saveBytesToText(packed);
      assert.equal(text.normalize('NFC'),text);
      assert.equal(text.normalize('NFKC'),text);
      const bytes=saveBytesFromText(JSON.parse(JSON.stringify(text)),packed.length,packed.length);
      assert.deepEqual(bytes,packed);
      assert.deepEqual(decompressSaveBytes(bytes,input.length),input);
    }
  }
  assert.equal(crc32(new TextEncoder().encode('123456789')),0xcbf43926);
});
it('rejects invalid codec streams, range and padding without silent truncation',()=>{
  assert.throws(()=>decompressSaveBytes(Uint8Array.from([0]),1));
  assert.throws(()=>decompressSaveBytes(Uint8Array.from([129,1]),5));
  assert.throws(()=>decompressSaveBytes(Uint8Array.from([0,5,129,0]),6));
  assert.throws(()=>decompressSaveBytes(Uint8Array.from([0,5,255,128,128,128,128]),10));
  assert.throws(()=>decompressSaveBytes(new Uint8Array(),MAX_SAVE_BYTES+1));
  assert.throws(()=>saveBytesFromText('a',1,1));
  assert.throws(()=>saveBytesFromText(String.fromCharCode(0x4e01),1,1));
  assert.throws(()=>saveBytesFromText('',1,1));
  assert.throws(()=>saveBytesFromText('',MAX_SAVE_BYTES+1,MAX_SAVE_BYTES));
});
it('preserves exact JSON and legacy dictionary format, rejects corrupt CRC and metadata',()=>{
  const legacy=JSON.stringify({format:'dkm-dictionary-1',dictionary:['selectedClub','id','x','notes','⚽'],data:{0:{1:'2'},3:['4']}});
  assert.deepEqual(decodeGameSave(legacy),{selectedClub:{id:'x'},notes:['⚽']});
  const state={selectedClub:{id:'test'},text:'⚽ÆØÅ\ud800'.repeat(100000),data:JSON.parse('{"__proto__":"literal","foo":3,"bar":[1,2]}')};
  const encoded=encodeGameSave(state);
  const wrapped=JSON.parse(encoded);
  assert.equal(wrapped.format,'dkm-lz-1');
  assert.equal(JSON.stringify(decodeGameSave(encoded)),JSON.stringify(state));
  assert.throws(()=>decodeGameSave(JSON.stringify({...wrapped,crc32:(wrapped.crc32^1)>>>0})));
  assert.throws(()=>decodeGameSave(JSON.stringify({...wrapped,encoding:'not-a-format'})));
  assert.throws(()=>decodeGameSave(JSON.stringify({...wrapped,bytes:MAX_SAVE_BYTES+1})));
  assert.throws(()=>decodeGameSave(JSON.stringify({...wrapped,packedBytes:wrapped.packedBytes+1})));
  assert.throws(()=>decodeGameSave(JSON.stringify({...wrapped,payload:'x'+wrapped.payload.slice(1)})));
});
