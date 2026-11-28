// Verifica que los ids del catálogo que envía un formulario existan y sean coherentes entre sí.
import { badRequest } from '../../shared/errors.js';

export function createCatalogService({ catalogRepository }) {
  async function assertLevelAndService({ levelId, serviceId }) {
    if (levelId && !(await catalogRepository.findLevel(levelId))) {
      throw badRequest('El nivel seleccionado no existe', [{ field: 'levelId', message: 'Nivel inválido' }]);
    }
    if (serviceId && !(await catalogRepository.findService(serviceId))) {
      throw badRequest('El servicio seleccionado no existe', [{ field: 'serviceId', message: 'Servicio inválido' }]);
    }
  }

  async function assertAcademicSelection({ levelId, gradeId, serviceId, shiftId }) {
    await assertLevelAndService({ levelId, serviceId });
    const grade = await catalogRepository.findGrade(gradeId);
    if (!grade || grade.levelId !== levelId) {
      throw badRequest('El grado no corresponde al nivel seleccionado', [
        { field: 'gradeId', message: 'Grado inválido para ese nivel' },
      ]);
    }
    if (!(await catalogRepository.findShift(shiftId))) {
      throw badRequest('El turno seleccionado no existe', [{ field: 'shiftId', message: 'Turno inválido' }]);
    }
  }

  return { assertLevelAndService, assertAcademicSelection };
}
