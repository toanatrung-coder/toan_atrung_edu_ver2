export const GRADES = ['6', '7', '8', '9', '10', '11', '12'];
export const gradeOptions = GRADES.map((g) => [g, 'Khối ' + g]);
export const classOptions = (classes) => classes.map((c) => [c.id, c.name]);
export const classMap = (classes) => new Map(classes.map((c) => [c.id, c.name]));
export const requireClasses = (classes) => {
  if (!classes.length) throw new Error('Hãy tạo lớp học trước.');
};
