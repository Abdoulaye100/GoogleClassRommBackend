const express = require('express');
const router = express.Router();
const db = require('../db'); // adapte selon ton fichier de connexion DB
const multer = require('multer');
const path = require('path');

// Configuration du stockage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/'); // Dossier de destination
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const name = Date.now() + '-' + file.originalname;
    cb(null, name);
  },
});

const upload = multer({ storage });

// GET /api/documents
router.get('/', async (req, res) => {
  try {
    const { classeId } = req.query;
    
    if (classeId) {
      // Récupérer les documents d'une classe spécifique
      const [rows] = await db.execute('SELECT * FROM documentation WHERE classe_id = ?', [classeId]);
      res.json(rows);
    } else {
      // Récupérer tous les documents (pour compatibilité)
      const [rows] = await db.execute('SELECT * FROM documentation');
      res.json(rows);
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});


// POST /api/documents/addDocumentations
router.post('/addDocumentations', upload.single('fichier'), async (req, res) => {
  const { titre, description, classeId } = req.body;
  const fichier = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;

  if (!titre || !classeId || !fichier) {
    return res.status(400).json({ message: 'Données manquantes' });
  }

  try {
    await db.execute(
      'INSERT INTO documentation (titre, description, fichier, classe_id) VALUES (?, ?, ?, ?)',
      [titre, description, fichier, classeId]
    );

    res.status(201).json({ message: 'Documentation ajoutée avec succès' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// Delete /api/documents/delete/:id
// ...existing code...
const fs = require('fs');
const uploadsDir = path.join(__dirname, '..', 'uploads');

// Delete /api/documents/delete/:id
router.delete('/delete/:id', async (req, res) => {
  const { id } = req.params;
  try {
    // 1. Récupérer le document
    const [docs] = await db.execute('SELECT fichier FROM documentation WHERE id = ?', [id]);
    if (docs.length === 0) {
      return res.status(404).json({ message: 'Documentation non trouvée' });
    }
    const fichier = docs[0].fichier;

    // 2. Supprimer le fichier du dossier uploads s'il existe
    if (fichier) {
      const filePath = path.join(uploadsDir, fichier);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    // 3. Supprimer le document dans la base de données
    const [result] = await db.execute('DELETE FROM documentation WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Documentation non trouvée' });
    }
    res.json({ message: 'Documentation supprimée avec succès' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});
//

module.exports = router;
