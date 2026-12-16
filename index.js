import 'dotenv/config';
import app from './src/app.js';

const PORTA = process.env.PORT || 3000;
app.listen(PORTA, () => console.log(`API na porta ${PORTA}`));