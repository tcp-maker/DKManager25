import assert from 'node:assert/strict';
export const chargeReferenceCapacity=500;
export const fee=120;
export const seed='ap3-r3r4-y3-validation-02';
export function surcharge(attendance,reference=chargeReferenceCapacity){
 assert.ok(Number.isSafeInteger(attendance)&&attendance>=0&&Number.isSafeInteger(reference)&&reference>=0);
 return Math.max(0,attendance-reference)*fee;
}
export function incrementalCharge(before,after,reference=chargeReferenceCapacity){
 return surcharge(after,reference)-surcharge(before,reference);
}
