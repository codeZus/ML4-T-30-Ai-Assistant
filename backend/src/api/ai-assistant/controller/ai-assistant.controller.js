import { generateAssistantResponseService } from "../service/ai-assistant.service.js";
import { BadRequestError } from "../../../utils/errors/index.js"; // Adjust path if needed

export const getAssistantAnswer = async (req, res, next) => {
  try {
    // Expecting the frontend to send the current question and an optional array of previous messages
    const { question, history = [] } = req.body;

    // Grabbing the user ID from the auth token payload
    const userId = req.user?.id || req.user?.user_id;

    if (!question) {
      throw new BadRequestError(
        "Please provide a question for the AI assistant.",
      );
    }

    const answer = await generateAssistantResponseService(
      userId,
      question,
      history,
    );

    res.status(200).json({
      success: true,
      data: {
        answer: answer,
      },
    });
  } catch (error) {
    next(error);
  }
};
