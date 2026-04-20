import OpenAI from 'openai';
import dotenv from 'dotenv';

dotenv.config();

// 使用一个默认的虚拟key或者检查环境变量
const apiKey = process.env.OPENAI_API_KEY || 'dummy-key-for-build';

const openai = new OpenAI({
  apiKey: apiKey,
});

// 简历解析的期望结构
export interface ParsedResume {
  personal_info: {
    name: string;
    email: string;
    phone: string;
    years_of_experience: number;
  };
  skills: string[];
  education: Array<{
    school: string;
    degree: string;
    major: string;
    start_date: string;
    end_date: string;
  }>;
  work_experience: Array<{
    company: string;
    title: string;
    start_date: string;
    end_date: string;
    description: string;
  }>;
  summary: string;
}

export const parseResumeText = async (resumeText: string): Promise<ParsedResume> => {
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content: `You are an expert HR assistant. Extract information from the provided resume text and return it as a structured JSON object matching this schema:
          {
            "personal_info": { "name": "", "email": "", "phone": "", "years_of_experience": 0 },
            "skills": ["skill1", "skill2"],
            "education": [{ "school": "", "degree": "", "major": "", "start_date": "", "end_date": "" }],
            "work_experience": [{ "company": "", "title": "", "start_date": "", "end_date": "", "description": "" }],
            "summary": "A brief 2-3 sentence summary of the candidate"
          }
          Ensure the response is ONLY valid JSON.`
        },
        {
          role: "user",
          content: resumeText
        }
      ],
      response_format: { type: "json_object" }
    });

    const content = response.choices[0].message.content;
    if (!content) {
      throw new Error("No content returned from OpenAI");
    }

    return JSON.parse(content) as ParsedResume;
  } catch (error) {
    console.error("Error parsing resume with AI:", error);
    throw error;
  }
};

export const matchResumeWithJob = async (parsedResume: ParsedResume, jobDescription: string): Promise<{ score: number; reasoning: string; missing_skills: string[] }> => {
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content: `You are an expert ATS (Applicant Tracking System). Compare the candidate's resume data with the job description.
          Return a JSON object with:
          1. "score": an integer from 0 to 100 representing the match percentage
          2. "reasoning": a brief explanation of why this score was given
          3. "missing_skills": an array of key skills mentioned in the job description but missing from the resume
          
          Respond ONLY with valid JSON.`
        },
        {
          role: "user",
          content: `Candidate Resume Data:\n${JSON.stringify(parsedResume, null, 2)}\n\nJob Description:\n${jobDescription}`
        }
      ],
      response_format: { type: "json_object" }
    });

    const content = response.choices[0].message.content;
    if (!content) {
      throw new Error("No content returned from OpenAI");
    }

    return JSON.parse(content);
  } catch (error) {
    console.error("Error matching resume with job:", error);
    throw error;
  }
};
