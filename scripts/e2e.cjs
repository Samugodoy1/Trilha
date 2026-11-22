/**
 * Teste ponta a ponta do Trilha (fluxo completo + tentativas de acesso indevido).
 * Uso: BASE_URL=http://localhost:3000 node scripts/e2e.cjs
 * Requer o banco de demonstração (npm run db:reset) e o servidor rodando.
 */
const { chromium } = require("playwright");
const { execSync } = require("node:child_process");

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const DB = process.env.DATABASE_URL ?? "postgresql://trilha:trilha@localhost:5432/trilha";
const sql = (q) => execSync(`psql "${DB}" -At -c "${q.replace(/"/g, '\\"')}"`).toString().trim();
const results = [];
const step = async (name, fn) => {
  const t = Date.now();
  try {
    await fn();
    results.push({ name, ok: true, ms: Date.now() - t });
    console.log(`✓ ${name}`);
  } catch (e) {
    results.push({ name, ok: false, error: String(e.message ?? e).split("\n")[0] });
    if (global.__shotPage && process.env.SHOTS) await global.__shotPage.screenshot({ path: `${process.env.SHOTS}/fail-${results.length}.png` }).catch(() => {});
    console.log(`✗ ${name}\n  ${String(e.message ?? e).split("\n").slice(0, 3).join("\n  ")}`);
  }
};
const expect = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

async function login(browser, email, viewport = { width: 1280, height: 860 }) {
  const ctx = await browser.newContext({ viewport, locale: "pt-BR", timezoneId: "America/Sao_Paulo" });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  await page.goto(`${BASE}/entrar`);
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', "trilha2026");
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/entrar")), page.click('button[type="submit"]')]);
  return { ctx, page };
}

(async () => {
  const browser = await chromium.launch();
  const stamp = Date.now().toString().slice(-6);
  const className = `5º ano Z${stamp.slice(-2)}`;
  const kid = `Clara Teste${stamp} Fictícia`;
  let staffCode, classId, studentId, inviteCode, guardianEmail = `familia${stamp}@exemplo.test`;

  const { page: t } = await login(browser, "helena@trilha.demo");
  global.__shotPage = t;
  if (process.env.DEBUG_NET) {
    const T0 = Date.now();
    t.on("request", (r) => r.method() === "POST" && console.log(`   [${Date.now() - T0}ms] → POST ${r.url().replace(BASE, "")}`));
    t.on("requestfinished", async (r) => r.method() === "POST" && console.log(`   [${Date.now() - T0}ms] ← ${(await r.response())?.status()} ${r.url().replace(BASE, "")} ${JSON.stringify((await r.response())?.headers()["x-action-revalidated"] ?? "")}`));
    t.on("requestfailed", (r) => console.log(`   [${Date.now() - T0}ms] ✗ ${r.method()} ${r.url().replace(BASE, "")} ${r.failure()?.errorText}`));
    t.on("pageerror", (e) => console.log("   pageerror", e.message.slice(0, 200)));
    t.on("console", (m) => m.type() === "error" && console.log("   console", m.text().slice(0, 200)));
  }

  await step("1. Professora cria uma turma", async () => {
    await t.goto(`${BASE}/turmas/nova`, { waitUntil: "networkidle" });
    await t.getByRole("button", { name: "Fundamental I", exact: true }).click();
    await t.getByLabel("Ano").selectOption("5");
    await t.getByRole("textbox", { name: "Turma" }).fill(`Z${stamp.slice(-2)}`);
    await Promise.all([t.waitForURL(/\/turmas\/[0-9a-f-]{36}$/), t.getByRole("button", { name: "Criar turma" }).click()]);
    classId = t.url().split("/").pop();
    await t.getByRole("heading", { name: className, level: 1 }).waitFor();
  });

  await step("2. Adiciona alunos (colando a lista da planilha)", async () => {
    await t.getByRole("button", { name: "Adicionar alunos" }).first().click();
    await t.getByLabel("Lista de alunos").fill(`${kid}\t10/05/2016\nBento Exemplo Silva\t02/03/2016\nIris Exemplo Souza\t21/09/2016`);
    await t.getByRole("button", { name: "Adicionar 3 alunos" }).click();
    await t.getByText("3 alunos adicionados").waitFor();
    studentId = sql(`select id from students where full_name='${kid}'`);
    expect(studentId.length === 36, "aluno não criado");
  });

  const term = (ordinal) => sql(`select t.id from terms t join schools s on s.id=t.school_id where s.short_name='Jardim das Acácias' and t.ordinal=${ordinal} and t.starts_on::text like '2026%'`);

  const launchRound = async (termOrdinal, date, level) => {
    await t.goto(`${BASE}/sondagens/nova?turma=${classId}`, { waitUntil: "networkidle" });
    await t.getByRole("radio", { name: /Hipóteses de escrita/ }).click();
    await t.getByLabel("Bimestre").selectOption(term(termOrdinal));
    await t.getByLabel("Aplicada em").fill(date);
    await t.getByRole("button", { name: "Começar lançamento" }).click();
    const group = t.getByRole("radiogroup", { name: `Nível de ${kid}` });
    await group.waitFor({ timeout: 45000 });
    await group.getByRole("radio", { name: level, exact: true }).click();
    await t.getByText("Salvo").first().waitFor();
  };

  await step("3. Registra uma sondagem (1º bimestre)", async () => {
    await launchRound(1, "2026-03-10", "SSV");
    const n = sql(`select count(*) from assessment_results r join students s on s.id=r.student_id where s.full_name='${kid}'`);
    expect(n === "1", `esperava 1 resultado, veio ${n}`);
  });

  await step("4. Adiciona uma observação pedagógica individual (privada)", async () => {
    await t.goto(`${BASE}/alunos/${studentId}`, { waitUntil: "networkidle" });
    await t.getByRole("button", { name: "Registrar" }).click();
    await t.getByLabel("Registro", { exact: true }).fill("Reconheceu as letras do próprio nome e começou a relacionar sons às letras iniciais.");
    await t.getByRole("button", { name: "Salvar registro" }).click();
    await t.getByText("Registro salvo").waitFor();
    const v = sql(`select e.visibility from journal_entries e join journal_entry_students j on j.entry_id=e.id where j.student_id='${studentId}' and not e.is_draft`);
    expect(v === "private", `visibilidade padrão deveria ser privada, veio ${v}`);
  });

  await step("5. Registra nova sondagem em outro bimestre (4º)", async () => {
    await launchRound(4, "2026-11-12", "A");
  });

  await step("6. Compara a evolução entre bimestres", async () => {
    await t.goto(`${BASE}/alunos/${studentId}/comparar?a=${term(1)}&b=${term(4)}`, { waitUntil: "networkidle" });
    await t.getByText(/Avançou em escrita/).waitFor();
  });

  await step("Convite seguro para a família (código + data de nascimento)", async () => {
    await t.goto(`${BASE}/alunos/${studentId}`, { waitUntil: "networkidle" });
    await t.getByRole("button", { name: "Mais" }).click();
    await t.getByRole("menuitem", { name: "Convidar responsável" }).click();
    await t.getByRole("button", { name: "Gerar convite" }).click();
    inviteCode = (await t.locator("p.font-mono").innerText()).trim();
    expect(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(inviteCode), `código inválido: ${inviteCode}`);
  });

  await step("7. Publica um resumo semanal (Nossa semana)", async () => {
    await t.goto(`${BASE}/semana/nova?turma=${classId}`, { waitUntil: "networkidle" });
    await t.getByLabel("Título").fill(`Semana das descobertas ${stamp}`);
    await t.getByRole("textbox", { name: "O que trabalhamos" }).fill("Estudamos os estados da água com experimentos simples.");
    await t.getByRole("textbox", { name: "Para continuar em casa" }).fill("Observem juntos o gelo derretendo em um copo.");
    await Promise.all([t.waitForURL(`${BASE}/semana`), t.getByRole("button", { name: /Publicar para/ }).click()]);
  });

  await step("8. Adiciona uma tarefa de casa", async () => {
    await t.goto(`${BASE}/tarefas?nova=1`, { waitUntil: "networkidle" });
    await t.getByRole("textbox", { name: "Título" }).fill(`Desenhar a água ${stamp}`);
    await t.getByRole("combobox", { name: "Turma" }).selectOption(classId);
    await t.getByRole("button", { name: "Publicar" }).click();
    await t.getByText("Tarefa publicada").waitFor();
  });

  // Família aceita o convite
  const fctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "pt-BR", timezoneId: "America/Sao_Paulo" });
  const f = await fctx.newPage();
  f.setDefaultTimeout(30000);

  await step("Convite: data de nascimento errada é recusada", async () => {
    await f.goto(`${BASE}/convite?codigo=${inviteCode}`, { waitUntil: "networkidle" });
    await f.getByRole("button", { name: "Continuar" }).click();
    await f.getByLabel(/Data de nascimento de Clara/).fill("2016-01-01");
    await f.getByLabel("Seu nome").fill("Rita Exemplo");
    await f.getByLabel("E-mail").fill(guardianEmail);
    await f.getByLabel("Senha").fill("familia2026abc");
    await f.getByRole("button", { name: "Confirmar e entrar" }).click();
    await f.getByText("A data de nascimento não confere").waitFor();
  });

  await step("Convite aceito com a data correta", async () => {
    await f.getByLabel(/Data de nascimento de Clara/).fill("2016-05-10");
    await Promise.all([f.waitForURL(`${BASE}/boas-vindas`), f.getByRole("button", { name: "Confirmar e entrar" }).click()]);
  });

  await step("Boas-vindas da família (primeiro acesso)", async () => {
    await f.getByRole("heading", { name: "Olá, Rita" }).waitFor();
    for (let n = 0; n < 4 && !(await f.getByRole("button", { name: "Ver a trilha de Clara" }).isVisible()); n++) {
      await f.getByRole("button", { name: "Continuar" }).click();
      await f.waitForTimeout(450);
    }
    await Promise.all([f.waitForURL(`${BASE}/familia`), f.getByRole("button", { name: "Ver a trilha de Clara" }).click()]);
  });

  await step("9. Professora compartilha um feedback individual", async () => {
    await t.goto(`${BASE}/alunos/${studentId}`, { waitUntil: "networkidle" });
    await t.getByRole("button", { name: "Feedback" }).click();
    await t.getByLabel("Título").fill("Clara reconheceu as letras do nome!");
    await t.getByLabel("Mensagem").fill("Olá, Rita! Hoje a Clara reconheceu todas as letras do próprio nome. Que alegria!");
    await t.getByRole("button", { name: "Enviar", exact: true }).click();
    await t.getByText("Feedback enviado", { exact: true }).waitFor();
  });

  await step("10. Responsável vê somente as informações autorizadas", async () => {
    await f.goto(`${BASE}/familia`, { waitUntil: "networkidle" });
    await f.getByRole("heading", { name: "Clara", level: 1 }).waitFor();
    await f.getByText("Clara reconheceu as letras do nome!").waitFor();
    await f.getByText(`Desenhar a água ${stamp}`).waitFor();
    await f.getByText(`Semana das descobertas ${stamp}`).waitFor();
    const html = await f.content();
    expect(!html.includes("relacionar sons às letras iniciais"), "observação privada vazou para a família");
    // Sondagem não compartilhada não aparece
    await f.goto(`${BASE}/familia/desenvolvimento`, { waitUntil: "networkidle" });
    expect(!(await f.content()).includes("Hipóteses de escrita"), "sondagem não compartilhada vazou para a família");
  });

  await step("11. Responsável envia um recado", async () => {
    await f.goto(`${BASE}/familia/mensagens`, { waitUntil: "networkidle" });
    await f.getByRole("button", { name: "Nova mensagem" }).click();
    await f.getByLabel("Assunto").fill(`Dúvida sobre a tarefa ${stamp}`);
    await f.getByRole("textbox", { name: "Mensagem" }).fill("Professora, o desenho pode ser feito com lápis de cor?");
    await Promise.all([f.waitForURL(/\/familia\/mensagens\/[0-9a-f-]{36}$/), f.getByRole("button", { name: "Enviar", exact: true }).click()]);
  });

  await step("12. Professora recebe e responde", async () => {
    await t.goto(`${BASE}/mensagens`, { waitUntil: "networkidle" });
    await t.getByText(`Dúvida sobre a tarefa ${stamp}`).click();
    await t.locator("#msg").fill("Pode sim, Rita! Lápis de cor ou giz de cera.");
    await t.getByRole("button", { name: "Enviar" }).click();
    await t.getByText("Pode sim, Rita! Lápis de cor ou giz de cera.", { exact: true }).last().waitFor();
    await f.reload({ waitUntil: "networkidle" });
    await f.getByText("Pode sim, Rita! Lápis de cor ou giz de cera.", { exact: true }).last().waitFor();
  });

  await step("13. Dados persistidos e corretamente vinculados", async () => {
    const r = sql(
      `select (select count(*) from enrollments where class_id='${classId}')||','||(select count(*) from assessment_results where student_id='${studentId}')||','||(select count(*) from guardian_links where student_id='${studentId}' and verified_at is not null)||','||(select count(*) from messages m join conversations c on c.id=m.conversation_id where c.student_id='${studentId}')||','||(select count(*) from feedbacks where student_id='${studentId}' and status='published')`,
    );
    expect(r === "3,2,1,2,1", `contagens inesperadas: ${r}`);
  });

  /* ───────── Tentativas de acesso indevido ───────── */
  const ids = {
    lucas: sql("select id from students where full_name='Lucas Ribeiro'"),
    sofia: sql("select id from students where full_name='Sofia Ribeiro'"),
    c3a: sql("select id from classes where name='3º ano A'"),
    pedroMedia: sql("select m.id from media m join portfolio_items p on p.id=m.owner_id where p.title='Desenho do Pedro'"),
    lucasPublicMedia: sql("select m.id from media m join portfolio_items p on p.id=m.owner_id where p.title='Girassol' and p.student_id=(select id from students where full_name='Lucas Ribeiro')"),
    lucasPrivateMedia: sql("select m.id from media m join portfolio_items p on p.id=m.owner_id where p.title='Colagem de folhas'"),
    julianaConv: sql("select c.id from conversations c where c.subject='Sugestões de leitura para casa'"),
    privateEntry: sql("select id from journal_entries where title='Faltas nesta e na semana passada'"),
    coordEntry: sql("select id from journal_entries where title='Melhora na interpretação'"),
    round: sql("select id from assessment_rounds where title='Leitura — 4º bimestre'"),
  };
  // Páginas transmitidas (streaming) mostram a tela 404 com status 200; por isso verificamos o conteúdo.
  const status = async (page, path) => {
    const res = await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    if (path.startsWith("/api/")) return res.status();
    if (res.status() === 404) return 404;
    const denied = await page.getByRole("heading", { name: "Não encontrado" }).isVisible().catch(() => false);
    return denied ? 404 : res.status();
  };

  const { page: jul } = await login(browser, "juliana@familia.demo");
  await step("Família não acessa área de professor nem outros alunos", async () => {
    expect((await status(jul, `/alunos/${ids.lucas}`)) === 404, "família abriu perfil pedagógico");
    expect((await status(jul, `/api/media/${ids.pedroMedia}`)) === 404, "família viu foto de aluno de outra família/escola");
    expect((await status(jul, `/api/media/${ids.lucasPrivateMedia}`)) === 404, "família viu item privado do portfólio");
    expect((await status(jul, `/api/media/${ids.lucasPublicMedia}`)) === 200, "família não viu item autorizado do próprio filho");
    expect((await status(jul, `/familia/mensagens/${sql("select c.id from conversations c where c.subject='Falta na sexta-feira (13)'")}`)) === 404, "família abriu conversa de outra família");
  });

  const { page: carlos } = await login(browser, "carlos@familia.demo");
  await step("Outra família não abre conversas nem fotos da Juliana", async () => {
    expect((await status(carlos, `/familia/mensagens/${ids.julianaConv}`)) === 404, "família abriu conversa alheia");
    expect((await status(carlos, `/api/media/${ids.lucasPublicMedia}`)) === 404, "família viu portfólio de outro aluno");
  });

  const { page: bea } = await login(browser, "beatriz@trilha.demo");
  await step("Professora de outra escola não acessa dados desta escola", async () => {
    expect((await status(bea, `/alunos/${ids.lucas}`)) === 404, "outra escola abriu aluno");
    expect((await status(bea, `/turmas/${ids.c3a}`)) === 404, "outra escola abriu turma");
    expect((await status(bea, `/sondagens/${ids.round}`)) === 404, "outra escola abriu sondagem");
    expect((await status(bea, `/api/media/${ids.lucasPublicMedia}`)) === 404, "outra escola viu mídia");
  });

  const { page: raf } = await login(browser, "rafael@trilha.demo");
  await step("Professor só acessa alunos das próprias turmas", async () => {
    expect((await status(raf, `/alunos/${ids.lucas}`)) === 404, "professor abriu aluno de outra turma");
    expect((await status(raf, `/alunos/${ids.sofia}`)) === 200, "professor não abriu a própria aluna");
    expect((await status(raf, `/diario/${ids.privateEntry}`)) === 404, "professor leu registro privado de colega");
  });

  const { page: marta } = await login(browser, "marta@trilha.demo");
  await step("Coordenação vê o compartilhado, nunca o privado", async () => {
    expect((await status(marta, `/diario/${ids.privateEntry}`)) === 404, "coordenação leu registro privado");
    expect((await status(marta, `/diario/${ids.coordEntry}`)) === 200, "coordenação não leu registro compartilhado");
    expect((await status(marta, `/alunos/${ids.lucas}`)) === 200, "coordenação não abriu aluno da escola");
  });

  const mobile = async () => {
    const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "pt-BR", timezoneId: "America/Sao_Paulo" })).newPage();
    p.setDefaultTimeout(30000);
    return p;
  };
  // Professor(a) criado(a) pela gestão: entra com a senha temporária, troca e cria a turma
  const firstAccess = async (p, email, temp, newPass, letter) => {
    await p.goto(`${BASE}/entrar`, { waitUntil: "networkidle" });
    await p.fill('input[name="email"]', email);
    await p.fill('input[name="password"]', temp);
    await Promise.all([p.waitForURL(`${BASE}/definir-senha`), p.click('button[type="submit"]')]);
    await p.getByLabel("Nova senha", { exact: true }).fill(newPass);
    await p.getByLabel("Repita a nova senha").fill(newPass);
    await Promise.all([p.waitForURL(`${BASE}/boas-vindas`), p.getByRole("button", { name: "Salvar e continuar" }).click()]);
    await p.getByRole("button", { name: "Continuar" }).click();
    await p.getByRole("heading", { name: "Com quem você trabalha?" }).waitFor();
    await p.getByRole("button", { name: "Continuar" }).click();
    await p.getByRole("textbox", { name: "Turma" }).fill(letter);
    await p.getByRole("button", { name: `Criar 3º ano ${letter}` }).click();
    await p.getByRole("heading", { name: "Seus alunos" }).waitFor();
  };
  const finishWizard = async (p) => {
    for (let n = 0; n < 3 && !(await p.getByRole("button", { name: "Começar a usar o Trilha" }).isVisible()); n++) {
      await p.waitForTimeout(450);
      for (const label of ["Agora não", "Continuar"]) if (await p.getByRole("button", { name: label }).isVisible()) { await p.getByRole("button", { name: label }).click(); break; }
    }
    await Promise.all([p.waitForURL(`${BASE}/hoje`), p.getByRole("button", { name: "Começar a usar o Trilha" }).click()]);
  };
  const createAccount = async (p, name, email, role = "Professor(a)") => {
    await p.getByRole("radio", { name: role }).click().catch(() => p.getByRole("button", { name: role }).click());
    await p.getByLabel("Nome completo").fill(name);
    await p.getByLabel("E-mail").fill(email);
    await p.getByRole("button", { name: "Criar conta" }).last().click();
    return (await p.locator("[data-temp-password]").innerText()).trim();
  };

  let laura, teacherTemp;
  await step("Gestão cadastra a escola e configura período, equipe e calendário", async () => {
    laura = await mobile();
    await laura.goto(`${BASE}/criar-conta`, { waitUntil: "networkidle" });
    await laura.getByLabel("Nome da escola").fill(`EMEF Exemplo ${stamp}`);
    await laura.getByLabel("Cidade").fill("Campinas");
    await laura.getByLabel("Seu nome completo").fill("Laura Exemplo Diretora");
    await laura.getByLabel("E-mail").fill(`dir${stamp}@exemplo.test`);
    await laura.getByLabel("Senha").fill("diretora2026x");
    await Promise.all([laura.waitForURL(`${BASE}/boas-vindas`), laura.getByRole("button", { name: "Cadastrar a escola" }).click()]);
    await laura.getByRole("heading", { name: "Boas-vindas, Laura" }).waitFor();
    await laura.getByRole("button", { name: "Continuar" }).click();
    await laura.getByRole("heading", { name: "Período letivo" }).waitFor();
    await laura.getByRole("button", { name: "Continuar" }).click();
    await laura.getByRole("heading", { name: "Monte a equipe" }).waitFor();
    await laura.getByRole("button", { name: "Adicionar pessoa" }).click();
    teacherTemp = await createAccount(laura, "Ana Exemplo Professora", `ana${stamp}@exemplo.test`);
    expect(/^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/.test(teacherTemp), `senha temporária inválida: ${teacherTemp}`);
    await laura.keyboard.press("Escape");
    await laura.waitForTimeout(400);
    await laura.getByRole("button", { name: "Continuar" }).click();
    await laura.getByRole("heading", { name: "Calendário escolar" }).waitFor();
    await laura.getByRole("button", { name: "Prefiro colar o texto" }).click();
    await laura.getByLabel("Texto do calendário").fill("02/02 – Início das aulas\n21 de abril – Tiradentes\n13 a 24/07 – Férias escolares\n09/12 Reunião de pais e mestres");
    await laura.getByRole("button", { name: "Encontrar as datas" }).click();
    await laura.getByText("4 datas encontradas").waitFor();
    await laura.getByRole("button", { name: "Adicionar 4 datas" }).click();
    await laura.getByText("4 datas adicionadas").waitFor();
    await laura.getByRole("button", { name: "Continuar" }).click();
    await laura.getByRole("heading", { name: "Tudo pronto" }).waitFor();
    await Promise.all([laura.waitForURL(`${BASE}/coordenacao`), laura.getByRole("button", { name: "Ir para a visão geral" }).click()]);
    const n = sql(`select count(*) from calendar_events e join schools s on s.id=e.school_id where s.name='EMEF Exemplo ${stamp}'`);
    expect(n === "4", `esperava 4 datas no calendário, veio ${n}`);
  });

  await step("Professora criada pela gestão troca a senha temporária e cria a turma", async () => {
    const ana = await mobile();
    await firstAccess(ana, `ana${stamp}@exemplo.test`, teacherTemp, "anaprofessora2026", "A");
    await ana.getByLabel("Lista de alunos").fill("Davi Exemplo Rocha\t04/04/2017\nEla Exemplo Prado\t11/11/2017");
    await ana.getByRole("button", { name: "Adicionar 2 alunos" }).click();
    expect(!(await ana.getByRole("heading", { name: "Período letivo" }).isVisible()), "professor não deve definir o calendário da escola");
    await finishWizard(ana);
    // a senha temporária deixou de funcionar
    const again = await mobile();
    await again.goto(`${BASE}/entrar`, { waitUntil: "networkidle" });
    await again.fill('input[name="email"]', `ana${stamp}@exemplo.test`);
    await again.fill('input[name="password"]', teacherTemp);
    await again.click('button[type="submit"]');
    await again.getByText("E-mail ou senha incorretos").waitFor();
  });

  await step("Professor não cria conta sozinho: cadastro é só para a gestão", async () => {
    const p = await mobile();
    await p.goto(`${BASE}/criar-conta`, { waitUntil: "networkidle" });
    await p.getByRole("radio", { name: "Sou professor(a)" }).click().catch(() => p.getByRole("button", { name: "Sou professor(a)" }).click());
    await p.getByText("A conta de professor é criada pela").waitFor();
    expect(!(await p.getByLabel("Senha").isVisible()), "formulário de conta avulsa de professor ainda aparece");
  });

  await step("Coordenação entra pelo código gerado pela gestão e vê a turma", async () => {
    await laura.goto(`${BASE}/equipe`, { waitUntil: "networkidle" });
    await laura.getByRole("button", { name: "Adicionar" }).first().click();
    await laura.getByRole("button", { name: "Prefiro mandar um código de convite" }).click();
    await laura.getByRole("radio", { name: "Coordenação" }).last().click().catch(() => {});
    await laura.getByRole("button", { name: "Gerar convite" }).click();
    staffCode = (await laura.locator("p.font-mono").last().innerText()).trim();
    expect(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(staffCode), `código inválido: ${staffCode}`);
    const c = await mobile();
    await c.goto(`${BASE}/convite?codigo=${staffCode}`, { waitUntil: "networkidle" });
    await c.getByRole("button", { name: "Continuar" }).click();
    await c.getByRole("heading", { name: "Entrar na coordenação" }).waitFor();
    await c.getByLabel("Seu nome").fill("Teresa Exemplo Coord");
    await c.getByLabel("E-mail").fill(`coord${stamp}@exemplo.test`);
    await c.getByLabel("Senha").fill("coordena2026x");
    await Promise.all([c.waitForURL(`${BASE}/coordenacao`), c.getByRole("button", { name: "Confirmar e entrar" }).click()]);
    await c.goto(`${BASE}/turmas`, { waitUntil: "networkidle" });
    await c.getByRole("heading", { name: "3º ano A" }).first().waitFor();
  });

  await step("Professora convida as famílias da turma de uma vez", async () => {
    await t.goto(`${BASE}/turmas/${classId}?aba=familias`, { waitUntil: "networkidle" });
    await t.getByText(/de 3 famílias conectadas/).waitFor();
    await t.getByRole("button", { name: /Convidar \d famílias?/ }).click();
    await t.getByRole("heading", { name: "Convites prontos" }).waitFor();
    const codes = await t.locator("ul p.font-mono").allInnerTexts();
    expect(codes.length >= 1 && codes.every((x) => /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(x.trim())), `códigos: ${codes}`);
  });

  await step("Professora indica um colega; gestão cria a conta; depois desativa e transfere a turma", async () => {
    // 1. Helena (sem cargo de gestão) não cria conta: indica
    await t.goto(`${BASE}/equipe`, { waitUntil: "networkidle" });
    await t.getByRole("button", { name: "Indicar um colega" }).click();
    await t.getByLabel("Nome do colega").fill(`Pedro Colega ${stamp}`);
    await t.getByLabel("E-mail").fill(`pedro${stamp}@exemplo.test`);
    await t.getByRole("button", { name: "Enviar indicação" }).click();
    await t.getByText("Indicação enviada").waitFor();
    const nUsers = sql(`select count(*) from users where email='pedro${stamp}@exemplo.test'`);
    expect(nUsers === "0", "indicação não pode criar conta sozinha");
    // 2. A coordenação aprova e cria a conta individual
    const { page: mk } = await login(browser, "marta@trilha.demo", { width: 390, height: 844 });
    await mk.goto(`${BASE}/equipe`, { waitUntil: "networkidle" });
    await mk.getByText(`Pedro Colega ${stamp}`).waitFor();
    await mk.getByRole("button", { name: "Criar conta" }).first().click();
    const temp = await createAccount(mk, `Pedro Colega ${stamp}`, `pedro${stamp}@exemplo.test`);
    await mk.keyboard.press("Escape");
    // 3. Ele entra, troca a senha e cria a turma
    const pc = await mobile();
    await firstAccess(pc, `pedro${stamp}@exemplo.test`, temp, "pedrocolega2026", "P");
    await pc.getByRole("button", { name: "Adicionar depois" }).click();
    await finishWizard(pc);
    // 4. Saiu da escola: a coordenação desativa e passa a turma para a Helena
    await mk.goto(`${BASE}/equipe`, { waitUntil: "networkidle" });
    await mk.getByRole("button", { name: new RegExp(`Pedro Colega ${stamp}`) }).click();
    await mk.getByRole("button", { name: "Desativar acesso" }).click();
    await mk.getByLabel(/As turmas de Pedro/).selectOption({ label: "Helena Prado" });
    await mk.getByRole("button", { name: "Desativar acesso de Pedro" }).click();
    await mk.getByText("Acesso de Pedro desativado").waitFor();
    await pc.goto(`${BASE}/hoje`, { waitUntil: "networkidle" });
    expect(new URL(pc.url()).pathname === "/entrar", "sessão do professor desativado continuou valendo");
    const owner = sql(`select u.email from teaching_assignments a join users u on u.id=a.user_id join classes c on c.id=a.class_id where c.name='3º ano P' order by a.created_at desc limit 1`);
    expect(owner === "helena@trilha.demo", `turma deveria ir para a Helena, foi para ${owner}`);
  });

  await step("Relatórios para imprimir: sondagem, notas (0 a 10), panorama e ficha", async () => {
    const roundId = sql(`select r.id from assessment_rounds r join classes c on c.id=r.class_id where c.name='3º ano A' and c.school_id=(select id from schools where short_name='Jardim das Acácias') order by r.applied_on desc limit 1`);
    await t.goto(`${BASE}/imprimir/sondagem/${roundId}`, { waitUntil: "networkidle" });
    await t.getByRole("heading", { name: "Distribuição da turma" }).waitFor();
    const c3a = sql(`select id from classes where name='3º ano A' and school_id=(select id from schools where short_name='Jardim das Acácias') and archived_at is null`);
    await t.goto(`${BASE}/imprimir/notas/${c3a}`, { waitUntil: "networkidle" });
    await t.getByRole("heading", { name: /Mapa de notas/ }).waitFor();
    const text = await t.locator("table").first().innerText();
    expect(!/\b(ND|ED|PD)\b/.test(text), "ainda há conceitos no lugar de notas");
    await t.goto(`${BASE}/imprimir/sondagens`, { waitUntil: "networkidle" });
    await t.getByRole("heading", { name: "Panorama das sondagens" }).waitFor();
    await t.goto(`${BASE}/imprimir/aluno/${ids.lucas}`, { waitUntil: "networkidle" });
    await t.getByRole("heading", { name: "Notas por bimestre (0 a 10)" }).waitFor();
    expect((await status(f, `/imprimir/aluno/${ids.lucas}`)) !== 200 || new URL(f.url()).pathname !== `/imprimir/aluno/${ids.lucas}`, "família abriu página de impressão da escola");
  });

  await step("Sem sessão: redireciona para entrar e bloqueia arquivos", async () => {
    const anon = await (await browser.newContext()).newPage();
    await anon.goto(`${BASE}/hoje`, { waitUntil: "networkidle" });
    expect(new URL(anon.url()).pathname === "/entrar", "página protegida abriu sem sessão");
    expect((await status(anon, `/api/media/${ids.lucasPublicMedia}`)) === 401, "arquivo servido sem sessão");
  });

  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} verificações passaram.`);
  process.exit(failed.length ? 1 : 0);
})();
