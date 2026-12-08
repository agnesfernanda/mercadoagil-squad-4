import bcrypt from 'bcrypt';
import { Usuario } from '../../src/models/sequelize/index.js';
import { sequelize } from '../../src/config/db.js';

try {
  const usuarios = await Usuario.unscoped().findAll();

  for (const usuario of usuarios) {
    const senhaValida = await bcrypt.compare(
      'MercadoAgil@123',
      usuario.senha
    );

    const hashProtegido = usuario.senha !== 'MercadoAgil@123';

    if (senhaValida && hashProtegido) {
      console.log('APROVADO:', usuario.email);
    } else {
      throw new Error(`Falha: ${usuario.email}`);
    }
  }

  const usuariosPublicos = await Usuario.findAll({ raw: true });

  const senhaOculta = usuariosPublicos.every(
    usuario => !Object.hasOwn(usuario, 'senha')
  );

  if (!senhaOculta) {
    throw new Error('Senha exposta na consulta');
  }

  console.log('Senhas ocultadas nas consultas padrao');

} finally {
  await sequelize.close();
}