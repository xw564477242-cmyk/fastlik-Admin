import React from 'react'
import ReactDOM from 'react-dom/client'
import { B9App } from './B9App'
import ErrorBoundary from './ErrorBoundary'
import './admin-app.css'
import './error-boundary.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><ErrorBoundary><B9App /></ErrorBoundary></React.StrictMode>,
)
