const express = require('express');
const router = express.Router();
const db = require('../db');
const multer = require('multer');
const path = require('path');

// Configuration de multer pour les fichiers de soumission
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/soumissions/');
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'soumission-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ 
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB max
  },
  fileFilter: function (req, file, cb) {
    // Autoriser les types de fichiers courants
    const allowedTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
      'image/jpeg',
      'image/png',
      'application/zip',
      'application/x-zip-compressed'
    ];
    
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Type de fichier non autorisé'), false);
    }
  }
});

// GET /api/soumissions/tache/:tacheId - Récupérer toutes les soumissions d'une tâche
router.get('/tache/:tacheId', async (req, res) => {
  try {
    const { tacheId } = req.params;
    const [rows] = await db.execute(
      `SELECT se.*, u.nom as etudiant_nom, e.matricule, t.titre as tache_titre, t.date_limite
       FROM soumission_etudiant se
       LEFT JOIN etudiant e ON se.etudiant_id = e.id
       LEFT JOIN utilisateur u ON e.id = u.id
       LEFT JOIN tache t ON se.tache_id = t.id
       WHERE se.tache_id = ?
       ORDER BY se.date_soumission DESC`,
      [tacheId]
    );
    res.json(rows);
  } catch (err) {
    console.error('Erreur lors de la récupération des soumissions:', err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// GET /api/soumissions/etudiant/:etudiantId - Récupérer toutes les soumissions d'un étudiant
router.get('/etudiant/:etudiantId', async (req, res) => {
  try {
    const { etudiantId } = req.params;
    const [rows] = await db.execute(
      `SELECT se.*, t.titre as tache_titre, t.date_limite, c.nom as classe_nom
       FROM soumission_etudiant se
       LEFT JOIN tache t ON se.tache_id = t.id
       LEFT JOIN classe c ON t.classe_id = c.id
       WHERE se.etudiant_id = ?
       ORDER BY se.date_soumission DESC`,
      [etudiantId]
    );
    res.json(rows);
  } catch (err) {
    console.error('Erreur lors de la récupération des soumissions:', err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// GET /api/soumissions/download/:filename - Télécharger un fichier de soumission
router.get('/download/:filename', async (req, res) => {
  try {
    const { filename } = req.params;
    const filePath = path.join(__dirname, '../uploads/soumissions', filename);
    
    // Vérifier si le fichier existe
    const fs = require('fs');
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'Fichier non trouvé' });
    }
    
    // Envoyer le fichier avec les bons headers
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.sendFile(filePath);
  } catch (err) {
    console.error('Erreur lors du téléchargement:', err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// GET /api/soumissions/:id - Récupérer une soumission spécifique
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await db.execute(
      `SELECT se.*, u.nom as etudiant_nom, e.matricule, t.titre as tache_titre, t.date_limite
       FROM soumission_etudiant se
       LEFT JOIN etudiant e ON se.etudiant_id = e.id
       LEFT JOIN utilisateur u ON e.id = u.id
       LEFT JOIN tache t ON se.tache_id = t.id
       WHERE se.id = ?`,
      [id]
    );
    
    if (rows.length === 0) {
      return res.status(404).json({ message: 'Soumission non trouvée' });
    }
    
    res.json(rows[0]);
  } catch (err) {
    console.error('Erreur lors de la récupération de la soumission:', err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// POST /api/soumissions - Créer une nouvelle soumission
router.post('/', upload.single('fichier'), async (req, res) => {
  const { tache_id, etudiant_id, commentaire } = req.body;
  const fichier = req.file;

  if (!tache_id || !etudiant_id) {
    return res.status(400).json({ message: 'tache_id et etudiant_id sont requis' });
  }

  try {
    // Vérifier si l'étudiant a déjà soumis pour cette tâche
    const [existingSubmissions] = await db.execute(
      'SELECT id FROM soumission_etudiant WHERE tache_id = ? AND etudiant_id = ?',
      [tache_id, etudiant_id]
    );

    if (existingSubmissions.length > 0) {
      return res.status(400).json({ message: 'Vous avez déjà soumis un devoir pour cette tâche' });
    }

    // Vérifier si la date limite n'est pas dépassée
    const [tache] = await db.execute(
      'SELECT date_limite FROM tache WHERE id = ?',
      [tache_id]
    );

    if (tache.length === 0) {
      return res.status(404).json({ message: 'Tâche non trouvée' });
    }

    const dateLimite = new Date(tache[0].date_limite);
    const maintenant = new Date();

    if (maintenant > dateLimite) {
      return res.status(400).json({ message: 'La date limite pour cette tâche est dépassée' });
    }

    // Insérer la soumission
    const [result] = await db.execute(
      'INSERT INTO soumission_etudiant (tache_id, etudiant_id, fichier_soumis, commentaire, date_soumission) VALUES (?, ?, ?, ?, NOW())',
      [tache_id, etudiant_id, fichier ? fichier.filename : null, commentaire || null]
    );

    res.status(201).json({ 
      message: 'Soumission créée avec succès',
      id: result.insertId,
      fichier: fichier ? fichier.filename : null
    });
  } catch (err) {
    console.error('Erreur lors de la création de la soumission:', err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// PUT /api/soumissions/:id - Modifier une soumission (commentaire seulement)
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { commentaire } = req.body;

  try {
    const [result] = await db.execute(
      'UPDATE soumission_etudiant SET commentaire = ? WHERE id = ?',
      [commentaire, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Soumission non trouvée' });
    }

    res.json({ message: 'Soumission modifiée avec succès' });
  } catch (err) {
    console.error('Erreur lors de la modification de la soumission:', err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// DELETE /api/soumissions/:id - Supprimer une soumission
router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    // Récupérer le nom du fichier avant de supprimer
    const [soumission] = await db.execute(
      'SELECT fichier_soumis FROM soumission_etudiant WHERE id = ?',
      [id]
    );

    const [result] = await db.execute('DELETE FROM soumission_etudiant WHERE id = ?', [id]);
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Soumission non trouvée' });
    }

    // Supprimer le fichier physique s'il existe
    if (soumission.length > 0 && soumission[0].fichier_soumis) {
      const fs = require('fs');
      const filePath = path.join(__dirname, '../uploads/soumissions/', soumission[0].fichier_soumis);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    res.json({ message: 'Soumission supprimée avec succès' });
  } catch (err) {
    console.error('Erreur lors de la suppression de la soumission:', err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// GET /api/soumissions/stats/tache/:tacheId - Statistiques des soumissions pour une tâche
router.get('/stats/tache/:tacheId', async (req, res) => {
  try {
    const { tacheId } = req.params;
    
    // Compter le nombre total de soumissions
    const [totalResult] = await db.execute(
      'SELECT COUNT(*) as total FROM soumission_etudiant WHERE tache_id = ?',
      [tacheId]
    );

    // Compter les soumissions en retard
    const [retardResult] = await db.execute(
      `SELECT COUNT(*) as retard 
       FROM soumission_etudiant se
       JOIN tache t ON se.tache_id = t.id
       WHERE se.tache_id = ? AND se.date_soumission > t.date_limite`,
      [tacheId]
    );

    // Récupérer le nombre total d'étudiants dans la classe
    const [tache] = await db.execute(
      'SELECT classe_id FROM tache WHERE id = ?',
      [tacheId]
    );

    let totalEtudiants = 0;
    if (tache.length > 0) {
      const [etudiantsResult] = await db.execute(
        'SELECT COUNT(*) as total FROM inscription WHERE classe_id = ?',
        [tache[0].classe_id]
      );
      totalEtudiants = etudiantsResult[0].total;
    }

    const stats = {
      totalSoumissions: totalResult[0].total,
      soumissionsEnRetard: retardResult[0].retard,
      totalEtudiants: totalEtudiants,
      tauxSoumission: totalEtudiants > 0 ? Math.round((totalResult[0].total / totalEtudiants) * 100) : 0
    };

    res.json(stats);
  } catch (err) {
    console.error('Erreur lors de la récupération des statistiques:', err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

module.exports = router; 