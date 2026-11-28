// Consultas al catálogo académico (niveles, grados, servicios, turnos) que usan otros módulos.
export function createCatalogRepository(prisma) {
  return {
    findLevel(id) {
      return prisma.level.findFirst({ where: { id, isActive: true } });
    },
    findGrade(id) {
      return prisma.grade.findFirst({ where: { id, isActive: true } });
    },
    findService(id) {
      return prisma.service.findFirst({ where: { id, isActive: true } });
    },
    findShift(id) {
      return prisma.shift.findFirst({ where: { id, isActive: true } });
    },
  };
}
