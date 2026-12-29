import React from 'react'
import ReactDOM from 'react-dom/client'
import { B7App } from './B7App'
import ErrorBoundary from './ErrorBoundary'
import './admin-app.css'
import './error-boundary.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><ErrorBoundary><B7App /></ErrorBoundary></React.StrictMode>,
)
