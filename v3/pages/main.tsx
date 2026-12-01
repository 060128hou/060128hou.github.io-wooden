import {createRoot} from 'react-dom/client';
import WorkshopApp from '../components/WorkshopApp';
import '../app/globals.css';
import '../app/teaching.css';
import '../app/zodiac.css';
import './pages.css';
createRoot(document.getElementById('root')!).render(<WorkshopApp/>);
