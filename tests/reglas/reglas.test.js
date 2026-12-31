import { readFileSync } from 'node:fs';
import { describe, it, beforeAll, beforeEach, afterAll } from 'vitest';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import {
  doc, getDoc, setDoc, updateDoc, deleteDoc, getDocs, collection, addDoc, arrayUnion, FieldPath, increment, writeBatch
} from 'firebase/firestore';

let env;
const db = (uid) => env.authenticatedContext(uid).firestore();
const casa = (uid) => doc(db(uid), 'houses/h1');

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-alacena',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') }
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const f = ctx.firestore();
    await setDoc(doc(f, 'houses/h1'), { members: ['ana'], membersInfo: { ana: { name: 'Ana' } }, inviteCode: 'ABC123', name: 'Casa' });
    await setDoc(doc(f, 'inviteCodes/ABC123'), { houseId: 'h1' });
    await setDoc(doc(f, 'houses/h1/purchases/p1'), { total: 10 });
  });
});

const unirse = (uid, codigo, extra = []) => updateDoc(casa(uid),
  'members', arrayUnion(uid), new FieldPath('membersInfo', uid), { name: uid }, 'codigoUsado', codigo, ...extra);

describe('acceso a una casa', () => {
  it('un miembro lee y escribe', async () => {
    await assertSucceeds(getDoc(casa('ana')));
    await assertSucceeds(addDoc(collection(db('ana'), 'houses/h1/purchases'), { total: 1 }));
  });
  it('una persona ajena no lee la casa ni sus compras', async () => {
    await assertFails(getDoc(casa('eva')));
    await assertFails(getDocs(collection(db('eva'), 'houses/h1/purchases')));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'houses/h1')));
  });
  it('nadie borra compras', () => assertFails(deleteDoc(doc(db('ana'), 'houses/h1/purchases/p1'))));
  it('un miembro guarda compra y saldos en un mismo lote', async () => {
    const f = db('ana');
    const lote = writeBatch(f);
    lote.set(doc(f, 'houses/h1/purchases/p2'), { total: 5 });
    lote.update(doc(f, 'houses/h1'), new FieldPath('monthlyBalances', '2026-12', 'byMember', 'ana', 'paid'), increment(5));
    await assertSucceeds(lote.commit());
  });
});

describe('unirse', () => {
  it('con el código correcto', async () => {
    await assertSucceeds(unirse('beto', 'ABC123'));
    await assertSucceeds(getDoc(casa('beto')));
  });
  it('no con un código incorrecto o ausente', async () => {
    await assertFails(unirse('eva', 'XXXXXX'));
    await assertFails(updateDoc(casa('eva'), { members: arrayUnion('eva') }));
  });
  it('no permite tocar otros datos ni sumar a terceros', async () => {
    await assertFails(unirse('eva', 'ABC123', ['name', 'Mía']));
    await assertFails(unirse('eva', 'ABC123', [new FieldPath('membersInfo', 'ana'), { name: 'X' }]));
    await assertFails(updateDoc(casa('eva'), { members: ['ana', 'otra'], codigoUsado: 'ABC123' }));
    await assertFails(updateDoc(casa('eva'), { members: ['eva', 'x'], codigoUsado: 'ABC123' }));
  });
  it('los códigos no se listan ni se crean para casas ajenas', async () => {
    await assertSucceeds(getDoc(doc(db('eva'), 'inviteCodes/ABC123')));
    await assertFails(getDocs(collection(db('eva'), 'inviteCodes')));
    await assertFails(setDoc(doc(db('eva'), 'inviteCodes/ZZZ999'), { houseId: 'h1' }));
  });
  it('se puede crear una casa propia y su código', async () => {
    const f = db('eva');
    await assertSucceeds(setDoc(doc(f, 'houses/h2'), { members: ['eva'], membersInfo: {}, inviteCode: 'QQQ111' }));
    await assertSucceeds(setDoc(doc(f, 'inviteCodes/QQQ111'), { houseId: 'h2' }));
    await assertFails(setDoc(doc(f, 'houses/h3'), { members: ['ana', 'eva'] }));
  });
});

it('cada miembro guarda solo su suscripción a avisos', async () => {
  await assertSucceeds(setDoc(doc(db('ana'), 'houses/h1/pushSubscriptions/ana'), { a: 1 }));
  await assertFails(setDoc(doc(db('ana'), 'houses/h1/pushSubscriptions/beto'), { a: 1 }));
});
