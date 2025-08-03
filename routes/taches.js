const express = require('express');
const router = express.Router();
const db = require('../db');

// GET /api/taches - Récupérer toutes les tâches d'une classe
router.get('/classe/:classeId', async (req, res) => {
  try {
    const { classeId } = req.params;
    const [rows] = await db.execute(
      'SELECT * FROM tache WHERE classe_id = ? ORDER BY date_limite ASC',
      [classeId]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// GET /api/taches/:id - Récupérer une tâche spécifique
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await db.execute('SELECT * FROM tache WHERE id = ?', [id]);
    
    if (rows.length === 0) {
      return res.status(404).json({ message: 'Tâche non trouvée' });
    }
    
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// POST /api/taches - Créer une nouvelle tâche
router.post('/', async (req, res) => {
  const { titre, description, date_limite, classe_id } = req.body;

  if (!titre || !classe_id) {
    return res.status(400).json({ message: 'Titre et classe_id sont requis' });
  }

  try {
    const [result] = await db.execute(
      'INSERT INTO tache (titre, description, date_limite, classe_id) VALUES (?, ?, ?, ?)',
      [titre, description, date_limite, classe_id]
    );

    res.status(201).json({ 
      message: 'Tâche créée avec succès',
      id: result.insertId 
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// PUT /api/taches/:id - Modifier une tâche
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { titre, description, date_limite } = req.body;

  try {
    const [result] = await db.execute(
      'UPDATE tache SET titre = ?, description = ?, date_limite = ? WHERE id = ?',
      [titre, description, date_limite, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Tâche non trouvée' });
    }

    res.json({ message: 'Tâche modifiée avec succès' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// DELETE /api/taches/:id - Supprimer une tâche
router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const [result] = await db.execute('DELETE FROM tache WHERE id = ?', [id]);
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Tâche non trouvée' });
    }

    res.json({ message: 'Tâche supprimée avec succès' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// GET /api/taches/etudiant/:etudiantId/upcoming - Tâches à venir pour un étudiant
router.get('/etudiant/:etudiantId/upcoming', async (req, res) => {
  const { etudiantId } = req.params;

  try {
    const [rows] = await db.execute(
      `SELECT 
         t.*,
         c.nom as classe_nom
       FROM tache t 
       JOIN inscription i ON t.classe_id = i.classe_id 
       JOIN classe c ON t.classe_id = c.id 
       WHERE i.etudiant_id = ? 
       AND t.id NOT IN (SELECT tache_id FROM soumission_etudiant WHERE etudiant_id = ?)
       AND t.date_limite >= CURDATE()
       ORDER BY t.date_limite ASC 
       LIMIT 10`,
      [etudiantId, etudiantId]
    );
    
    res.json(rows);
  } catch (err) {
    console.error('Erreur lors de la récupération des tâches à venir:', err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

module.exports = router; 