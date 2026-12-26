import test from 'node:test';
import assert from 'node:assert/strict';
import { parseStructuredExam } from '../src/domain/latexImport.js';

const table = String.raw`\section*{II. ĐÚNG/SAI}
\begin{enumerate}
\item Cho $A=\sqrt{(x-2)^2}$.
\begin{center}
\renewcommand{\arraystretch}{1.5}
\begin{tabularx}{0.96\textwidth}{|>{\raggedright\arraybackslash}X|c|}
\hline
Khẳng định & Đúng/Sai \\
\hline
a) Ý một. & \\
\hline
b) Ý hai. & Đ \\
\hline
c) Ý ba. & S \\
\hline
\end{tabularx}
\end{center}
\end{enumerate}`;

test('câu đúng/sai viết bằng bảng tabularx được nhận là câu Đ/S', () => {
  const { questions } = parseStructuredExam(table);
  assert.equal(questions.length, 1);
  const q = questions[0];
  assert.equal(q.type, 'tf');
  assert.equal(q.text, 'Cho $A=\\sqrt{(x-2)^2}$.');
  assert.deepEqual(q.statements.map((s) => s.answer), [null, true, false]);
  assert.equal(q.needsKey, true);
  assert.ok(!q.text.includes('tabularx'));
});
