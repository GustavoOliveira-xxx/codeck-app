// Busca o GLB do Zolack (binário) e entrega ao GLTFLoader como ArrayBuffer.
// Fica fora do pré-cache do service worker: o navegador baixa só a versão que vai usar.
export async function carregarGLB(loader, nome) {
  const r = await fetch(new URL(`./${nome}.glb`, import.meta.url));
  if (!r.ok) throw new Error(`modelo ${nome} indisponível (${r.status})`);
  return loader.parseAsync(await r.arrayBuffer(), '');
}
