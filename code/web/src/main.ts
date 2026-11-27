import { createApp } from 'vue'
import Root from './Root.vue'
import { router } from './router'
import './styles/tokens.css'
import './styles/app.css'
import './styles/edu.css'

createApp(Root).use(router).mount('#app')
