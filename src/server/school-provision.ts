import "server-only";
import { getDb, schema } from "@/db";

const LEVELS = (labels: [string, string, string][]) =>
  labels.map(([label, short, family], i) => ({ key: `${short}${i}`, short, label, description: label, familyDescription: family }));

/**
 * Cria a escola com calendário, disciplinas e modelos de sondagem iniciais, e o vínculo
 * de quem a cadastrou (sempre gestão; na coordenação, também o papel pedagógico).
 * Não é uma ação de servidor: só o cadastro da escola a chama.
 */
export async function provisionSchool(userId: string, d: { name: string; city: string; state: string }, founder: "direcao" | "coordenacao") {
  const db = await getDb();
  const year = new Date().getFullYear();
  const membershipId = await db.transaction(async (tx) => {
    const [school] = await tx
      .insert(schema.schools)
      .values({
        name: d.name,
        shortName: d.name.replace(/^(EMEF|EMEI|EE|Escola( Municipal| Estadual)?)\s+/i, ""),
        city: d.city,
        state: d.state.toUpperCase(),
        evaluationModel: "numeric",
        conceptScale: [
          { key: "ND", label: "Ainda não desenvolvido", description: "A habilidade ainda não aparece nas atividades." },
          { key: "ED", label: "Em desenvolvimento", description: "Aparece com apoio e em algumas situações." },
          { key: "D", label: "Desenvolvido", description: "Aparece com autonomia na maior parte das situações." },
          { key: "PD", label: "Plenamente desenvolvido", description: "Aparece com autonomia e em situações novas." },
        ],
      })
      .returning();
    const [ay] = await tx.insert(schema.academicYears).values({ schoolId: school.id, year, startsOn: `${year}-02-02`, endsOn: `${year}-12-15` }).returning();
    await tx.insert(schema.terms).values([
      { schoolId: school.id, academicYearId: ay.id, ordinal: 1, name: "1º bimestre", startsOn: `${year}-02-02`, endsOn: `${year}-04-17` },
      { schoolId: school.id, academicYearId: ay.id, ordinal: 2, name: "2º bimestre", startsOn: `${year}-04-27`, endsOn: `${year}-07-10` },
      { schoolId: school.id, academicYearId: ay.id, ordinal: 3, name: "3º bimestre", startsOn: `${year}-07-27`, endsOn: `${year}-09-30` },
      { schoolId: school.id, academicYearId: ay.id, ordinal: 4, name: "4º bimestre", startsOn: `${year}-10-01`, endsOn: `${year}-12-15` },
    ]);
    await tx.insert(schema.subjects).values(
      [["Língua Portuguesa", "linguagens"], ["Matemática", "matematica"], ["Ciências", "ciencias_natureza"], ["História", "ciencias_humanas"], ["Geografia", "ciencias_humanas"], ["Arte", "linguagens"]].map(([name, area]) => ({ schoolId: school.id, name, area })),
    );
    await tx.insert(schema.assessmentTemplates).values([
      {
        schoolId: school.id, kind: "escrita", name: "Hipóteses de escrita", createdById: userId,
        scale: LEVELS([["Pré-silábico", "PS", "Está descobrindo que a escrita representa os sons da fala."], ["Silábico sem valor sonoro", "SSV", "Escreve partes das palavras, ainda sem relacionar letras e sons."], ["Silábico com valor sonoro", "SCV", "Usa uma letra por sílaba, já ligando letras e sons."], ["Silábico-alfabético", "SA", "Às vezes escreve uma letra por sílaba, às vezes a sílaba completa."], ["Alfabético", "A", "Escreve as palavras representando todos os sons."]]),
      },
      {
        schoolId: school.id, kind: "leitura", name: "Fluência leitora", createdById: userId,
        scale: LEVELS([["Ainda não leitor", "NL", "Está conhecendo as letras."], ["Leitor de sílabas", "LS", "Lê pedacinhos das palavras."], ["Leitor de palavras", "LP", "Lê palavras inteiras."], ["Leitor de frases", "LF", "Lê frases curtas e entende."], ["Leitor de texto sem fluência", "LT", "Lê textos curtos, com pausas."], ["Leitor fluente", "LFL", "Lê com ritmo e entende o que lê."]]),
      },
    ]);
    // Quem cadastra a escola administra a equipe. Na coordenação, entra também com o papel pedagógico.
    const [admin] = await tx.insert(schema.memberships).values({ userId, schoolId: school.id, role: "admin", title: founder === "direcao" ? "Direção" : "Gestão", onboardedAt: null }).returning();
    if (founder === "direcao") return admin.id;
    const [coord] = await tx.insert(schema.memberships).values({ userId, schoolId: school.id, role: "coordinator", title: "Coordenação pedagógica" }).returning();
    return coord.id;
  });
  return membershipId;
}
