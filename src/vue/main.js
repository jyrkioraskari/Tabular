import { createApp } from 'vue';
import PrimeVue from 'primevue/config';
import Aura from '@primeuix/themes/aura';
import App from './App.vue';
import '@xyflow/vue/style.css';
import '../styles.css';
import './styles.css';

createApp(App)
  .use(PrimeVue, {
    theme: {
      preset: Aura,
      options: { darkModeSelector: 'none' },
    },
  })
  .mount('#app');
