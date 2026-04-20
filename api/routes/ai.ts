import { Router } from 'express';
import { parseResumeText, matchResumeWithJob } from '../services/ai';

const router = Router();

// POST /api/ai/parse-resume
router.post('/parse-resume', async (req, res) => {
  try {
    const { text } = req.body;
    
    if (!text) {
      return res.status(400).json({ error: 'Resume text is required' });
    }

    const parsedData = await parseResumeText(text);
    res.json(parsedData);
  } catch (error) {
    console.error('Error in /parse-resume:', error);
    res.status(500).json({ error: 'Failed to parse resume' });
  }
});

// POST /api/ai/match-job
router.post('/match-job', async (req, res) => {
  try {
    const { parsedResume, jobDescription } = req.body;
    
    if (!parsedResume || !jobDescription) {
      return res.status(400).json({ error: 'Both parsedResume and jobDescription are required' });
    }

    const matchResult = await matchResumeWithJob(parsedResume, jobDescription);
    res.json(matchResult);
  } catch (error) {
    console.error('Error in /match-job:', error);
    res.status(500).json({ error: 'Failed to match resume with job' });
  }
});

export default router;
