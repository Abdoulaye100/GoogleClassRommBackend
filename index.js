const express = require('express');
const cors = require('cors');
require('dotenv').config();
const authRoutes = require('./routes/auth'); // Crée ce dossier/fichier
const classRoutes = require('./routes/classes');
const documentRoutes = require('./routes/documents');
const tacheRoutes = require('./routes/taches');
const soumissionRoutes = require('./routes/soumissions');
const messageRoutes = require('./routes/messages');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;


app.use(cors({ origin: 'http://localhost:5173', credentials: true }));
app.use(express.json());
app.use('/api', authRoutes);
app.use('/api/classes', classRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/taches', tacheRoutes);
app.use('/api/soumissions', soumissionRoutes);
app.use('/api/messages', messageRoutes);
// Rendre les fichiers du dossier uploads accessibles publiquement
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));


app.get('/', (req, res) => {
  res.send('API en ligne 🚀');
});

app.listen(PORT, () => {
  console.log(`Serveur lancé sur http://localhost:${PORT}`);
});
