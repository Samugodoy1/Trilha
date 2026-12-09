ALTER TABLE "schools"
ADD COLUMN "terminology" jsonb NOT NULL
DEFAULT '{"studentSingular":"aluno","studentPlural":"alunos","classSingular":"turma","classPlural":"turmas","gradeSingular":"ano","gradePlural":"anos"}'::jsonb;
