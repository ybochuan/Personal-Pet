import {createApp} from 'vue'
import App from './App.vue'
import './style.css'
import {preloadPropMaterials} from './cat25-prop-material.ts'
import propAtlas from './assets/cat25-materials.webp?inline'
import weatherAtlas from './assets/cat25-weather-materials.webp?inline'
void preloadPropMaterials(propAtlas,weatherAtlas)
createApp(App).mount('#app')
