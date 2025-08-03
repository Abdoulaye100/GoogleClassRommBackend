const express = require('express');
const router = express.Router();
const db = require('../db'); // adapte selon ton fichier de connexion DB
const multer = require('multer');
const path = require('path');



router.post('/', async (req, res) => {
  const { nom, code, annee, prof_id } = req.body;

  if (!nom || !annee || !prof_id) {
    return res.status(400).json({ message: 'Champs requis manquants' });
  }

  try {
    // Vérifie si un code similaire existe déjà
    const [existing] = await db.execute('SELECT id FROM classe WHERE code = ?', [code]);

    if (existing.length > 0) {
      return res.status(409).json({ message: 'Ce code de classe existe déjà. Veuillez réessayer.' });
    }

    // Insertion si unique
    await db.execute(
      'INSERT INTO classe (nom, code, annee, prof_id) VALUES (?, ?, ?, ?)',
      [nom, code, annee, prof_id]
    );

    res.status(201).json({ message: 'Classe créée avec succès.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});


// Récupérer les classes d’un prof
router.get('/prof/:profId', async (req, res) => {
  const { profId } = req.params;

  try {
    const [rows] = await db.execute(
      'SELECT * FROM classe WHERE prof_id = ?',
      [profId]
    );
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Récupérer une classe par son ID avec les informations du professeur
router.get('/byId/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const [rows] = await db.execute(
      `SELECT c.*, u.nom as professeur_nom, u.email as professeur_email 
       FROM classe c 
       LEFT JOIN professeur p ON c.prof_id = p.id 
       LEFT JOIN utilisateur u ON p.id = u.id 
       WHERE c.id = ?`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Classe non trouvée' });
    }

    res.json(rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});




//Mise à jour d’une classe
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { nom,annee } = req.body;

  if (!nom || !annee) {
    return res.status(400).json({ message: 'Champs requis manquants.' });
  }

  try {
    const [result] = await db.execute(
      'UPDATE classe SET nom = ?, annee = ? WHERE id = ?',
      [nom, annee, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Classe non trouvée.' });
    }

    res.json({ message: 'Classe mise à jour avec succès.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});


// supprimer une classe
router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const [result] = await db.execute(
      'DELETE FROM classe WHERE id = ?',
      [id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Classe non trouvée.' });
    }

    res.json({ message: 'Classe supprimée avec succès.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});


// Obtenir le nombre d'élèves dans une classe
router.get('/:id/eleves-count', async (req, res) => {
  const { id } = req.params;
  try {
    const [result] = await db.execute(
      'SELECT COUNT(*) AS nb_eleves FROM inscription WHERE classe_id = ?',
      [id]
    );
    res.json({ nb_eleves: result[0].nb_eleves });
  } catch (err) {
    res.status(500).json({ message: "Erreur lors du comptage des élèves", error: err.message });
  }
});


// GET : classes d’un étudiant
router.get('/etudiant/:etudiantId', async (req, res) => {
  const { etudiantId } = req.params;

  try {
    const [rows] = await db.execute(
      `SELECT c.id, c.nom, c.code, c.annee, c.prof_id, u.nom as professeur_nom, u.email as professeur_email
       FROM classe c
       JOIN inscription i ON i.classe_id = c.id
       LEFT JOIN professeur p ON c.prof_id = p.id 
       LEFT JOIN utilisateur u ON p.id = u.id 
       WHERE i.etudiant_id = ?`,
      [etudiantId]
    );

    res.json(rows);
  } catch (error) {
    console.error('Erreur lors de la récupération des classes de l’étudiant', error);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});


router.post('/inscriptions', async (req, res) => {
  const { etudiant_id, code } = req.body;

  if (!etudiant_id || !code) {
    return res.status(400).json({ message: 'Etudiant ou code manquant.' });
  }

  try {
    // 1. Vérifie si la classe existe
    const [classeRows] = await db.execute('SELECT id FROM classe WHERE code = ?', [code]);
    if (classeRows.length === 0) {
      return res.status(404).json({ message: 'Classe non trouvée.' });
    }
    const classe_id = classeRows[0].id;

    // 2. Vérifie si l'étudiant est déjà inscrit
    const [inscriptionRows] = await db.execute(
      'SELECT * FROM inscription WHERE etudiant_id = ? AND classe_id = ?',
      [etudiant_id, classe_id]
    );
    if (inscriptionRows.length > 0) {
      return res.status(409).json({ message: 'Vous êtes déjà inscrit dans cette classe.' });
    }

    // 3. Inscrire l'étudiant
    await db.execute(
      'INSERT INTO inscription (etudiant_id, classe_id) VALUES (?, ?)',
      [etudiant_id, classe_id]
    );

    res.status(201).json({ message: 'Inscription réussie !' });
  } catch (error) {
    console.error('Erreur lors de l\'inscription :', error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
});


// GET /api/classes/:id/etudiants
router.get('/:id/etudiants', async (req, res) => {
  const { id } = req.params;
  try {
    const [rows] = await db.query(`
      SELECT u.id, u.nom, e.matricule
      FROM inscription i
      JOIN etudiant e ON i.etudiant_id = e.id
      JOIN utilisateur u ON u.id = e.id
      WHERE i.classe_id = ?
    `, [id]);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur lors de la récupération des étudiants' });
  }
});



// DELETE http://localhost:3000/api/classes/retirerEtudiant/${id}
router.delete('/retirerEtudiant/:id', async (req, res) => {
  const { classId } = req.body;
  const etudiant_id = req.params.id;

  try {
    const [result] = await db.execute(
      'DELETE FROM inscription WHERE etudiant_id = ? and classe_id = ?',
      [etudiant_id,classId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Inscription non trouvée.' });
    }

    res.json({ message: 'Etudiant Rétirer' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Récupérer les statistiques d'une classe
router.get('/stats/:id', async (req, res) => {
  const { id } = req.params;

  try {
    // Compter les tâches
    const [tachesResult] = await db.execute(
      'SELECT COUNT(*) as count FROM tache WHERE classe_id = ?',
      [id]
    );

    // Compter les documents
    const [documentsResult] = await db.execute(
      'SELECT COUNT(*) as count FROM documentation WHERE classe_id = ?',
      [id]
    );

    // Compter les étudiants
    const [etudiantsResult] = await db.execute(
      'SELECT COUNT(*) as count FROM inscription WHERE classe_id = ?',
      [id]
    );

    const stats = {
      taches: tachesResult[0].count,
      documents: documentsResult[0].count,
      etudiants: etudiantsResult[0].count
    };

    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/classes/stats/professeur/:profId - Statistiques du dashboard professeur
router.get('/stats/professeur/:profId', async (req, res) => {
  const { profId } = req.params;

  try {
    // Statistiques des classes du professeur
    const [classesResult] = await db.execute(
      'SELECT COUNT(*) as totalClasses FROM classe WHERE prof_id = ?',
      [profId]
    );

    // Statistiques des étudiants
    const [studentsResult] = await db.execute(
      `SELECT COUNT(DISTINCT i.etudiant_id) as totalStudents 
       FROM inscription i 
       JOIN classe c ON i.classe_id = c.id 
       WHERE c.prof_id = ?`,
      [profId]
    );

    // Statistiques des tâches
    const [tasksResult] = await db.execute(
      `SELECT COUNT(*) as totalTasks 
       FROM tache t 
       JOIN classe c ON t.classe_id = c.id 
       WHERE c.prof_id = ?`,
      [profId]
    );

    // Statistiques des documents
    const [documentsResult] = await db.execute(
      `SELECT COUNT(*) as totalDocuments 
       FROM documentation d 
       JOIN classe c ON d.classe_id = c.id 
       WHERE c.prof_id = ?`,
      [profId]
    );

    // Soumissions en attente (toutes les soumissions)
    const [pendingResult] = await db.execute(
      `SELECT COUNT(*) as pendingSubmissions 
       FROM soumission_etudiant se 
       JOIN tache t ON se.tache_id = t.id 
       JOIN classe c ON t.classe_id = c.id 
       WHERE c.prof_id = ?`,
      [profId]
    );

    // Activité récente (dernières soumissions)
    const [activityResult] = await db.execute(
      `SELECT 
         se.id,
         se.date_soumission,
         t.titre as tache_titre,
         c.nom as classe_nom,
         u.nom as etudiant_nom
       FROM soumission_etudiant se 
       JOIN tache t ON se.tache_id = t.id 
       JOIN classe c ON t.classe_id = c.id 
       JOIN etudiant e ON se.etudiant_id = e.id 
       JOIN utilisateur u ON e.id = u.id 
       WHERE c.prof_id = ? 
       ORDER BY se.date_soumission DESC 
       LIMIT 5`,
      [profId]
    );

    const stats = {
      totalClasses: classesResult[0].totalClasses,
      totalStudents: studentsResult[0].totalStudents,
      totalTasks: tasksResult[0].totalTasks,
      totalDocuments: documentsResult[0].totalDocuments,
      pendingSubmissions: pendingResult[0].pendingSubmissions,
      recentActivity: activityResult.map(activity => ({
        description: `${activity.etudiant_nom} a soumis "${activity.tache_titre}" dans ${activity.classe_nom}`,
        date: new Date(activity.date_soumission).toLocaleDateString('fr-FR')
      }))
    };

    res.json(stats);
  } catch (error) {
    console.error('Erreur lors de la récupération des statistiques professeur:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET /api/classes/stats/etudiant/:etudiantId - Statistiques du dashboard étudiant
router.get('/stats/etudiant/:etudiantId', async (req, res) => {
  const { etudiantId } = req.params;

  try {
    // Classes de l'étudiant
    const [classesResult] = await db.execute(
      'SELECT COUNT(*) as totalClasses FROM inscription WHERE etudiant_id = ?',
      [etudiantId]
    );

    // Tâches totales
    const [tasksResult] = await db.execute(
      `SELECT COUNT(*) as totalTasks 
       FROM tache t 
       JOIN inscription i ON t.classe_id = i.classe_id 
       WHERE i.etudiant_id = ?`,
      [etudiantId]
    );

    // Tâches terminées (soumissions)
    const [completedResult] = await db.execute(
      'SELECT COUNT(*) as completedTasks FROM soumission_etudiant WHERE etudiant_id = ?',
      [etudiantId]
    );

    // Tâches en attente
    const [pendingResult] = await db.execute(
      `SELECT COUNT(*) as pendingTasks 
       FROM tache t 
       JOIN inscription i ON t.classe_id = i.classe_id 
       WHERE i.etudiant_id = ? 
       AND t.id NOT IN (SELECT tache_id FROM soumission_etudiant WHERE etudiant_id = ?)`,
      [etudiantId, etudiantId]
    );

    // Total des soumissions
    const [submissionsResult] = await db.execute(
      'SELECT COUNT(*) as totalSubmissions FROM soumission_etudiant WHERE etudiant_id = ?',
      [etudiantId]
    );

    // Activité récente
    const [activityResult] = await db.execute(
      `SELECT 
         se.date_soumission,
         t.titre as tache_titre,
         c.nom as classe_nom
       FROM soumission_etudiant se 
       JOIN tache t ON se.tache_id = t.id 
       JOIN classe c ON t.classe_id = c.id 
       WHERE se.etudiant_id = ? 
       ORDER BY se.date_soumission DESC 
       LIMIT 5`,
      [etudiantId]
    );

    const stats = {
      totalClasses: classesResult[0].totalClasses,
      totalTasks: tasksResult[0].totalTasks,
      completedTasks: completedResult[0].completedTasks,
      pendingTasks: pendingResult[0].pendingTasks,
      totalSubmissions: submissionsResult[0].totalSubmissions,
      recentActivity: activityResult.map(activity => ({
        description: `Vous avez soumis "${activity.tache_titre}" dans ${activity.classe_nom}`,
        date: new Date(activity.date_soumission).toLocaleDateString('fr-FR')
      }))
    };

    res.json(stats);
  } catch (error) {
    console.error('Erreur lors de la récupération des statistiques étudiant:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET /api/classes/professeur/:profId - Classes du professeur avec statistiques
router.get('/professeur/:profId', async (req, res) => {
  const { profId } = req.params;

  try {
    const [rows] = await db.execute(
      `SELECT 
         c.*,
         COUNT(DISTINCT i.etudiant_id) as etudiants_count,
         COUNT(DISTINCT t.id) as taches_count,
         COUNT(DISTINCT d.id) as documents_count
       FROM classe c 
       LEFT JOIN inscription i ON c.id = i.classe_id 
       LEFT JOIN tache t ON c.id = t.classe_id 
       LEFT JOIN documentation d ON c.id = d.classe_id 
       WHERE c.prof_id = ? 
       GROUP BY c.id 
       ORDER BY c.id DESC`,
      [profId]
    );
    res.json(rows);
  } catch (error) {
    console.error('Erreur lors de la récupération des classes professeur:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET /api/classes/etudiant/:etudiantId - Classes de l'étudiant avec statistiques
router.get('/etudiant/:etudiantId', async (req, res) => {
  const { etudiantId } = req.params;

  try {
    const [rows] = await db.execute(
      `SELECT 
         c.*,
         u.nom as professeur_nom,
         COUNT(DISTINCT t.id) as taches_count,
         COUNT(DISTINCT d.id) as documents_count
       FROM inscription i 
       JOIN classe c ON i.classe_id = c.id 
       JOIN professeur p ON c.prof_id = p.id 
       JOIN utilisateur u ON p.id = u.id 
       LEFT JOIN tache t ON c.id = t.classe_id 
       LEFT JOIN documentation d ON c.id = d.classe_id 
       WHERE i.etudiant_id = ? 
       GROUP BY c.id 
       ORDER BY c.id DESC`,
      [etudiantId]
    );
    res.json(rows);
  } catch (error) {
    console.error('Erreur lors de la récupération des classes étudiant:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
