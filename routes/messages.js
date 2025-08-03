const express = require('express');
const router = express.Router();
const db = require('../db');

// GET /api/messages/classe/:classeId - Récupérer tous les messages publics d'une classe
router.get('/classe/:classeId', async (req, res) => {
  try {
    const { classeId } = req.params;
    const [rows] = await db.execute(
      `SELECT m.*, u.nom as expediteur_nom, u.role as expediteur_role
       FROM messages m
       LEFT JOIN utilisateur u ON m.expediteur_id = u.id
       WHERE m.classe_id = ? AND m.type_message = 'public'
       ORDER BY m.date_envoi DESC`,
      [classeId]
    );
    res.json(rows);
  } catch (err) {
    console.error('Erreur lors de la récupération des messages:', err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// GET /api/messages/prive/:userId - Récupérer tous les messages privés d'un utilisateur
router.get('/prive/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const [rows] = await db.execute(
      `SELECT m.*, 
              u_exp.nom as expediteur_nom, u_exp.role as expediteur_role,
              u_dest.nom as destinataire_nom, u_dest.role as destinataire_role
       FROM messages m
       LEFT JOIN utilisateur u_exp ON m.expediteur_id = u_exp.id
       LEFT JOIN utilisateur u_dest ON m.destinataire_id = u_dest.id
       WHERE (m.expediteur_id = ? OR m.destinataire_id = ?) AND m.type_message = 'prive'
       ORDER BY m.date_envoi DESC`,
      [userId, userId]
    );
    res.json(rows);
  } catch (err) {
    console.error('Erreur lors de la récupération des messages privés:', err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// GET /api/messages/contacts/:userId - Récupérer la liste des contacts pour un utilisateur
router.get('/contacts/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    
    // Récupérer les utilisateurs avec qui l'utilisateur a échangé des messages privés
    const [rows] = await db.execute(
      `SELECT DISTINCT 
              u.id, u.nom, u.email, u.role
       FROM utilisateur u
       WHERE u.id IN (
         SELECT DISTINCT 
           CASE 
             WHEN m.expediteur_id = ? THEN m.destinataire_id
             ELSE m.expediteur_id
           END
         FROM messages m
         WHERE (m.expediteur_id = ? OR m.destinataire_id = ?) 
         AND m.type_message = 'prive'
         AND u.id != ?
       )
       ORDER BY u.nom`,
      [userId, userId, userId, userId]
    );
    
    res.json(rows);
  } catch (err) {
    console.error('Erreur lors de la récupération des contacts:', err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// GET /api/messages/conversation/:userId1/:userId2 - Récupérer la conversation entre deux utilisateurs
router.get('/conversation/:userId1/:userId2', async (req, res) => {
  try {
    const { userId1, userId2 } = req.params;
    const [rows] = await db.execute(
      `SELECT m.*, 
              u_exp.nom as expediteur_nom, u_exp.role as expediteur_role
       FROM messages m
       LEFT JOIN utilisateur u_exp ON m.expediteur_id = u_exp.id
       WHERE m.type_message = 'prive'
       AND ((m.expediteur_id = ? AND m.destinataire_id = ?) 
            OR (m.expediteur_id = ? AND m.destinataire_id = ?))
       ORDER BY m.date_envoi ASC`,
      [userId1, userId2, userId2, userId1]
    );
    res.json(rows);
  } catch (err) {
    console.error('Erreur lors de la récupération de la conversation:', err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// POST /api/messages - Envoyer un nouveau message
router.post('/', async (req, res) => {
  const { expediteur_id, destinataire_id, classe_id, contenu, type_message } = req.body;

  if (!expediteur_id || !contenu) {
    return res.status(400).json({ message: 'expediteur_id et contenu sont requis' });
  }

  if (type_message === 'prive' && !destinataire_id) {
    return res.status(400).json({ message: 'destinataire_id est requis pour les messages privés' });
  }

  if (type_message === 'public' && !classe_id) {
    return res.status(400).json({ message: 'classe_id est requis pour les messages publics' });
  }

  try {
    const [result] = await db.execute(
      'INSERT INTO messages (expediteur_id, destinataire_id, classe_id, contenu, type_message, date_envoi) VALUES (?, ?, ?, ?, ?, NOW())',
      [expediteur_id, destinataire_id || null, classe_id || null, contenu, type_message || 'public']
    );

    // Récupérer le message créé avec les informations de l'expéditeur
    const [newMessage] = await db.execute(
      `SELECT m.*, u.nom as expediteur_nom, u.role as expediteur_role
       FROM messages m
       LEFT JOIN utilisateur u ON m.expediteur_id = u.id
       WHERE m.id = ?`,
      [result.insertId]
    );

    res.status(201).json({ 
      message: 'Message envoyé avec succès',
      data: newMessage[0]
    });
  } catch (err) {
    console.error('Erreur lors de l\'envoi du message:', err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// PUT /api/messages/:id/lu - Marquer un message comme lu
router.put('/:id/lu', async (req, res) => {
  try {
    const { id } = req.params;
    const [result] = await db.execute(
      'UPDATE messages SET lu = TRUE WHERE id = ?',
      [id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Message non trouvé' });
    }

    res.json({ message: 'Message marqué comme lu' });
  } catch (err) {
    console.error('Erreur lors du marquage du message:', err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// GET /api/messages/non-lus/:userId - Récupérer le nombre de messages non lus
router.get('/non-lus/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const [rows] = await db.execute(
      `SELECT COUNT(*) as count
       FROM messages
       WHERE destinataire_id = ? AND lu = FALSE AND type_message = 'prive'`,
      [userId]
    );
    res.json({ count: rows[0].count });
  } catch (err) {
    console.error('Erreur lors de la récupération des messages non lus:', err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// DELETE /api/messages/:id - Supprimer un message
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const [result] = await db.execute('DELETE FROM messages WHERE id = ?', [id]);
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Message non trouvé' });
    }

    res.json({ message: 'Message supprimé avec succès' });
  } catch (err) {
    console.error('Erreur lors de la suppression du message:', err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

module.exports = router; 